import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, Component, input, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import {
  ActivatedRoute,
  Router,
  convertToParamMap,
  provideRouter,
  type ParamMap,
} from '@angular/router';
import { Subject } from 'rxjs';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { CourseBudgetManagerComponent } from '../../../admin/slices/17-ai-consumption/pages/course-budget-manager/course-budget-manager.component';
import { CourseCreditEconomyAdminComponent } from '../../../admin/slices/17-ai-consumption/pages/course-credit-economy-admin/course-credit-economy-admin.component';
import { fakeResource } from '../../../admin/slices/09-llm-providers/data-access/fake-resource.testing';
import { CourseAiHeaderComponent } from '../../ui/course-ai-header/course-ai-header.component';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CourseAiConsumptionService } from '../../data-access/course-ai-consumption.service';
import type { CourseAiRoster } from '../../data-access/course-ai-consumption.models';
import summary from '../../testing/credits/professor-summary.json';
import students from '../../testing/credits/professor-students.json';
import student from '../../testing/credits/professor-student.json';
import { CourseCreditAdministrationComponent } from '../course-credit-administration/course-credit-administration.component';
import { CourseCreditFundingComponent } from '../course-credit-funding/course-credit-funding.component';
import { CohortAiCreditsPageComponent, initialTab } from './cohort-ai-credits-page.component';
import { LoggerService } from '../../../../core/logger/logger.service';
const BASE = '/api/llm/courses/' + summary.course_cohort_id + '/ai-consumption/credits';
@Component({ selector: 'app-course-ai-header', template: '' })
class HeaderStub {}
/** The funding block reads the V2 economy on its own and has its own spec. */
@Component({ selector: 'app-course-credit-funding', template: '' })
class FundingStub {
  readonly cohortId = input<string>();
  readonly canWrite = input(false);
}

/** The budget manager reads and writes the budget on its own and has its own spec. */
@Component({ selector: 'app-course-budget-manager', template: '' })
class BudgetManagerStub {
  readonly cohortId = input('');
  readonly courseLabel = input('');
  readonly managed = input(false);
  readonly teacherFunded = input(false);
}
/** The ADMIN credit economy panel reads the V2 funding on its own and has its own spec. */
@Component({ selector: 'app-course-credit-economy-admin', template: '' })
class EconomyAdminStub {
  readonly cohortId = input<string>();
}

describe('CohortAiCreditsPageComponent', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<CohortAiCreditsPageComponent>>;
  let http: HttpTestingController;
  const cohort = signal({ id: summary.course_cohort_id, aiEnabled: true });
  const subject = signal<string | null>('teacher');
  const canWrite = signal(false);
  /** Capabilities of the session; a teacher holds none of the course budget or funding ones. */
  const granted = signal<ReadonlySet<string>>(new Set());
  let poolConfigured = true;
  let params: Subject<ParamMap>;
  let roster: ReturnType<typeof fakeResource<CourseAiRoster | undefined>>;
  /** Route snapshot, so a test can open the page as it is reached from a student detail. */
  let snapshot: { paramMap: ParamMap; queryParamMap: ParamMap };
  beforeEach(async () => {
    cohort.set({ id: summary.course_cohort_id, aiEnabled: true });
    subject.set('teacher');
    canWrite.set(false);
    granted.set(new Set());
    poolConfigured = true;
    params = new Subject<ParamMap>();
    snapshot = {
      paramMap: convertToParamMap({ cohortId: summary.course_cohort_id }),
      queryParamMap: convertToParamMap({}),
    };
    const part = { paramMap: params.asObservable(), snapshot };
    roster = fakeResource<CourseAiRoster | undefined>({
      students: [
        {
          id: 'membership',
          userId: student.student_id,
          fullName: 'Ana Pérez',
          email: '',
          role: 'STUDENT',
          status: 'VALIDATED',
        },
        {
          id: 'membership-2',
          userId: 'student-without-records',
          fullName: 'Bruno Díaz',
          email: '',
          role: 'STUDENT',
          status: 'VALIDATED',
        },
      ],
      expectedCount: 2,
      pendingPages: 0,
      failedPages: [],
      complete: true,
    });
    const rosterResource = { ...roster, set: roster.value.set };
    await TestBed.configureTestingModule({
      imports: [CohortAiCreditsPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { ...part, pathFromRoot: [part] } },
        { provide: CohortContextFacade, useValue: { cohort, isStudent: signal(false), canWrite } },
        { provide: TokenStoreService, useValue: { userId: subject } },
        {
          provide: PermissionsService,
          useValue: { can: (capability: string): boolean => granted().has(capability) },
        },
        {
          provide: CourseAiConsumptionService,
          useValue: { studentsRosterResource: (): typeof rosterResource => rosterResource },
        },
      ],
    })
      .overrideComponent(CohortAiCreditsPageComponent, {
        remove: {
          imports: [
            CourseAiHeaderComponent,
            CourseCreditFundingComponent,
            CourseBudgetManagerComponent,
            CourseCreditEconomyAdminComponent,
          ],
        },
        add: { imports: [HeaderStub, FundingStub, BudgetManagerStub, EconomyAdminStub] },
      })
      .compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CohortAiCreditsPageComponent);
  });
  afterEach(() => {
    http.verify({ ignoreCancelled: true });
    params.complete();
  });
  function flushPool(): void {
    for (const req of http.match(request => request.url.endsWith('/ai-budget/credits'))) {
      req.flush({
        course_cohort_id: cohort().id,
        unit: 'CREDITS',
        policy_version: 'CREDITS_V1',
        configured: poolConfigured,
        version: 1,
        as_of: '2026-10-26T00:00:00Z',
        total: { credits: '1000', exact_credits: '1000' },
        allocated: { credits: '0', exact_credits: '0' },
        committed_outside_allocations: { credits: '0', exact_credits: '0' },
        available: { credits: '1000', exact_credits: '1000' },
        distributable_credits: '1000',
      });
    }
  }
  function tick(): void {
    fixture.detectChanges();
    TestBed.inject(ApplicationRef).tick();
    flushPool();
  }
  async function settle(): Promise<void> {
    await fixture.whenStable();
    tick();
  }
  /** Lets responses and effects run while a request is still open (whenStable would wait). */
  async function pending(): Promise<void> {
    tick();
    await Promise.resolve();
    tick();
  }
  function request(url: string): ReturnType<HttpTestingController['expectOne']> {
    return http.expectOne(req => req.url === url);
  }
  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
  async function load(): Promise<void> {
    tick();
    request(BASE).flush(summary);
    request(BASE + '/students').flush(students);
    await settle();
  }
  function summaryWithConsumed(exactCredits: string): typeof summary {
    return {
      ...summary,
      financial: {
        ...summary.financial,
        balance: {
          ...summary.financial.balance,
          consumed: { ...summary.financial.balance.consumed, exact_credits: exactCredits },
        },
      },
    };
  }
  it('shows navigation and the disabled message without issuing credit requests', () => {
    cohort.set({ id: summary.course_cohort_id, aiEnabled: false });
    fixture.detectChanges();
    TestBed.inject(ApplicationRef).tick();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('app-course-ai-section-nav a').length).toBe(5);
    expect(host.querySelector('app-course-ai-header')).not.toBeNull();
    expect(host.textContent).toContain('Este curso no tiene IA habilitada');
    expect(http.match(() => true)).toEqual([]);
  });
  it('retries a failed roster without rereading credits and restores its names', async () => {
    const loadedRoster = roster.value();
    roster.value.set(undefined);
    roster.error.set(new HttpErrorResponse({ status: 503 }));
    await load();
    const retry = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find(
      button => button.textContent?.trim() === 'Reintentar',
    );
    expect(retry).toBeDefined();
    retry!.click();
    tick();
    expect(roster.reload).toHaveBeenCalledOnce();
    http.expectNone(() => true);
    roster.error.set(undefined);
    roster.value.set(loadedRoster);
    tick();
    expect(fixture.componentInstance.names()[student.student_id]).toBe('Ana Pérez');
  });
  it.each([401, 403])('does not retry an unauthorized roster: %s', async status => {
    roster.value.set(undefined);
    roster.error.set(new HttpErrorResponse({ status }));
    await load();
    const buttons = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')];
    expect(buttons.some(button => button.textContent?.trim() === 'Reintentar')).toBe(false);
    fixture.componentInstance.retryRoster();
    expect(roster.reload).not.toHaveBeenCalled();
    http.expectNone(() => true);
  });
  it('queues a changed balance until the pending student snapshot finishes', async () => {
    await load();
    const page = fixture.componentInstance;
    page.refreshSummary();
    tick();
    request(BASE).flush(summaryWithConsumed('7000.000'));
    await pending();
    const olderSnapshot = request(BASE + '/students');
    page.refreshSummary();
    tick();
    request(BASE).flush(summaryWithConsumed('8000.000'));
    await pending();
    http.expectNone(req => req.url === BASE + '/students');
    olderSnapshot.flush(students);
    let latestSnapshot: ReturnType<typeof request> | undefined;
    await vi.waitFor(() => {
      tick();
      latestSnapshot ??= http.match(req => req.url === BASE + '/students')[0];
      expect(latestSnapshot).toBeDefined();
    });
    latestSnapshot!.flush(students);
    await settle();
    expect(page.allLoaded()).toBe(true);
    page.refreshSummary();
    tick();
    request(BASE).flush(summaryWithConsumed('8000.000'));
    await settle();
    http.expectNone(() => true);
  });
  it('drops a queued student refresh when the course changes', async () => {
    await load();
    const page = fixture.componentInstance;
    page.refreshSummary();
    tick();
    request(BASE).flush(summaryWithConsumed('7000.000'));
    await pending();
    const olderSnapshot = request(BASE + '/students');
    page.refreshSummary();
    tick();
    request(BASE).flush(summaryWithConsumed('8000.000'));
    await pending();
    cohort.set({ id: 'other', aiEnabled: true });
    params.next(convertToParamMap({ cohortId: 'other' }));
    tick();
    expect(olderSnapshot.cancelled).toBe(true);
    const otherBase = '/api/llm/courses/other/ai-consumption/credits';
    request(otherBase).flush({ ...summary, course_cohort_id: 'other' });
    request(otherBase + '/students').flush({
      ...students,
      course_cohort_id: 'other',
      items: [],
    });
    await settle();
    http.expectNone(() => true);
  });
  it('lets an explicit write refresh replace the queued student refresh', async () => {
    await load();
    const page = fixture.componentInstance;
    page.refreshSummary();
    tick();
    request(BASE).flush(summaryWithConsumed('7000.000'));
    await pending();
    const olderSnapshot = request(BASE + '/students');
    page.refreshSummary();
    tick();
    request(BASE).flush(summaryWithConsumed('8000.000'));
    await pending();
    page.refreshAfterWrite();
    tick();
    expect(olderSnapshot.cancelled).toBe(true);
    request(BASE).flush(summaryWithConsumed('9000.000'));
    request(BASE + '/students').flush(students);
    await settle();
    http.expectNone(() => true);
    expect(page.allLoaded()).toBe(true);
  });
  it('shows the course credits with three main indicators, without reserved nor USD', async () => {
    await load();
    const host = fixture.nativeElement as HTMLElement;
    expect(text()).toContain('Créditos del curso');
    for (const label of ['Asignados', 'Consumidos', 'Disponibles']) expect(text()).toContain(label);
    expect(text()).not.toContain('Reservados');
    expect(text()).not.toMatch(/USD|US\$/);
    expect(text()).not.toContain('courseAiCredits.');
    expect(host.querySelector('app-back-link')).toBeNull();
    const helps = [...host.querySelectorAll('app-help-hint button')].map(button =>
      button.getAttribute('aria-label'),
    );
    expect(helps).toEqual([
      'Ayuda: Créditos disponibles',
      'Ayuda: Columnas de créditos por alumno',
    ]);
    const tabs = [...host.querySelectorAll<HTMLAnchorElement>('app-course-ai-section-nav a')];
    expect(tabs.map(tab => tab.textContent?.trim())).toEqual([
      'Proveedores LLM',
      'Modelos LLM',
      'Calibración',
      'Créditos',
      'Consumo',
    ]);
    expect(tabs[3].getAttribute('aria-current')).toBe('page');
    // The student name is the only control that opens the detail (no row click).
    const link = [...host.querySelectorAll<HTMLAnchorElement>('a.student-link')].find(anchor =>
      anchor.textContent?.includes('Ana Pérez'),
    );
    expect(link).toBeDefined();
    expect(fixture.componentInstance.studentLink(student.student_id)).toEqual([
      'students',
      student.student_id,
    ]);
    expect(host.querySelectorAll('main')).toHaveLength(0);
    http.expectNone(req => req.method !== 'GET');
  });
  it('tells the professor why credits cannot be distributed in a course without budget', async () => {
    canWrite.set(true);
    poolConfigured = false;
    await load();
    expect(text()).toContain('Todavía no podés distribuir créditos');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('app-course-credit-administration form'),
    ).toBeNull();
  });
  it('lists every course student once all pages are loaded, telling apart states without zeros', async () => {
    tick();
    request(BASE).flush(summary);
    request(BASE + '/students').flush({ ...students, items: [], next_cursor: 'opaque' });
    await pending();
    // A student may be on a page not loaded yet: the table waits for the last page, read alone.
    expect(fixture.componentInstance.allLoaded()).toBe(false);
    expect((fixture.nativeElement as HTMLElement).querySelector('generic-table')).toBeNull();
    expect(text()).not.toContain('Ver más');
    const next = request(BASE + '/students');
    expect(next.request.params.get('cursor')).toBe('opaque');
    next.flush(students);
    await settle();
    const rows = fixture.componentInstance.filtered();
    const byId = new Map(rows.map(row => [row.id, row]));
    expect(rows).toHaveLength(3);
    expect(byId.get(student.student_id)).toMatchObject({
      name: 'Ana Pérez',
      allocated: '50.000',
      consumed: '6.000',
      available: '42.000',
      alert: '',
    });
    expect(byId.get('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')).toMatchObject({
      allocated: '0',
      alert: 'Se activa en el primer uso',
    });
    expect(byId.get('student-without-records')).toMatchObject({
      name: 'Bruno Díaz',
      allocated: '—',
      consumed: '—',
      available: '—',
      alert: 'Sin cuenta de créditos',
    });
    expect(text()).toContain('Estado');
    // Students without records stay last whatever the credit order.
    const page = fixture.componentInstance;
    page.onSort({ key: 'availableRank', direction: 'asc' });
    expect(page.sort()).toEqual({ key: 'availableRank', direction: 'desc' });
    expect(page.filtered().map(row => row.id)).toEqual([
      student.student_id,
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'student-without-records',
    ]);
    page.onSort({ key: 'availableRank', direction: 'desc' });
    expect(page.filtered().at(-1)?.id).toBe('student-without-records');
  });
  it('offers to add credits from each row, only to active students, choosing them alone', async () => {
    canWrite.set(true);
    await load();
    const host = fixture.nativeElement as HTMLElement;
    expect(text()).toContain('Acciones');
    const labels = [...host.querySelectorAll('generic-table generic-button button')].map(button =>
      button.getAttribute('aria-label'),
    );
    // In the credit records but not an active student of the roster: no command can reach them,
    // so their row offers nothing instead of a disabled button.
    expect(labels).toEqual(
      expect.arrayContaining(['Cargar créditos a Ana Pérez', 'Cargar créditos a Bruno Díaz']),
    );
    expect(labels).toHaveLength(2);
    const ana = host.querySelector<HTMLButtonElement>(
      'generic-table button[aria-label="Cargar créditos a Ana Pérez"]',
    );
    expect(ana?.disabled).toBe(false);
    ana?.click();
    tick();
    const administration = fixture.debugElement.query(
      By.directive(CourseCreditAdministrationComponent),
    ).componentInstance as CourseCreditAdministrationComponent;
    expect(administration.recipients()).toEqual([student.student_id]);
  });
  it('leaves the row actions out for a professor who cannot write', async () => {
    await load();
    expect(text()).not.toContain('Acciones');
    expect(text()).not.toContain('Cargar créditos');
  });
  it('gives the funding block the course and the write membership of the page', async () => {
    await load();
    const funding = (): FundingStub =>
      fixture.debugElement.query(By.directive(FundingStub)).componentInstance as FundingStub;
    expect(funding().cohortId()).toBe(summary.course_cohort_id);
    expect(funding().canWrite()).toBe(false);
    canWrite.set(true);
    fixture.detectChanges();
    expect(funding().canWrite()).toBe(true);
  });
  it('lets whoever writes the course budget edit it here, with the cohort of the route', async () => {
    granted.set(new Set(['manageCourseAiBudget']));
    await load();
    const manager = fixture.debugElement.query(By.directive(BudgetManagerStub));
    expect(manager).not.toBeNull();
    expect((manager.componentInstance as BudgetManagerStub).cohortId()).toBe(
      summary.course_cohort_id,
    );
    // The editor replaces the read-only pool; the cohort write membership plays no part.
    expect(canWrite()).toBe(false);
    expect((fixture.nativeElement as HTMLElement).querySelector('#pool-title')).toBeNull();
  });
  it('keeps the course budget read-only for a teacher, who distributes it', async () => {
    canWrite.set(true);
    await load();
    expect(fixture.debugElement.query(By.directive(BudgetManagerStub))).toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('#pool-title')).not.toBeNull();
  });
  it('shows the credit economy panel instead of the teacher block to who decides the funding', async () => {
    granted.set(new Set(['readCourseCreditFunding', 'manageCourseCreditEconomy']));
    await load();
    const panel = fixture.debugElement.query(By.directive(EconomyAdminStub));
    expect((panel.componentInstance as EconomyAdminStub).cohortId()).toBe(summary.course_cohort_id);
    expect(fixture.debugElement.query(By.directive(FundingStub))).toBeNull();
  });
  it('asks before leaving with an amount typed in the distribution, and lets go without one', async () => {
    canWrite.set(true);
    await load();
    const page = fixture.componentInstance;
    await expect(page.canLeave()).resolves.toBe(true);
    const administration = fixture.debugElement.query(
      By.directive(CourseCreditAdministrationComponent),
    ).componentInstance as CourseCreditAdministrationComponent;
    administration.credits.set('500');
    const leaving = page.canLeave();
    // The budget answers first (nothing to check for a teacher), then the drafts are asked about.
    await new Promise(resolve => setTimeout(resolve));
    fixture.detectChanges();
    expect(page.discardOpen()).toBe(true);
    page.decideDiscard(false);
    await expect(leaving).resolves.toBe(false);
    const again = page.canLeave();
    await new Promise(resolve => setTimeout(resolve));
    page.decideDiscard(true);
    await expect(again).resolves.toBe(true);
  });
  it('splits the page into tabs whose panels stay mounted, so a switch keeps every draft', async () => {
    canWrite.set(true);
    await load();
    const page = fixture.componentInstance;
    expect(page.tabs().map(tab => tab.id)).toEqual([
      'balances',
      'distribution',
      'institutional',
      'contributions',
    ]);
    const host = fixture.nativeElement as HTMLElement;
    const panels = [...host.querySelectorAll<HTMLElement>('[role="tabpanel"]')];
    expect(panels).toHaveLength(4);
    expect(panels.filter(panel => !panel.hidden)).toHaveLength(1);
    const administration = fixture.debugElement.query(
      By.directive(CourseCreditAdministrationComponent),
    ).componentInstance as CourseCreditAdministrationComponent;
    administration.credits.set('500');
    page.selectTab('institutional');
    fixture.detectChanges();
    page.selectTab('distribution');
    fixture.detectChanges();
    // The same instance, with its draft: nothing was destroyed by switching.
    expect(
      fixture.debugElement.query(By.directive(CourseCreditAdministrationComponent))
        .componentInstance,
    ).toBe(administration);
    expect(administration.credits()).toBe('500');
    page.selectTab('not-a-tab');
    expect(page.activeTab()).toBe('distribution');
  });
  it('leaves the teacher contributions tab out for who administers the economy', async () => {
    granted.set(new Set(['manageCourseCreditEconomy']));
    await load();
    expect(fixture.componentInstance.tabs().map(tab => tab.id)).not.toContain('contributions');
  });
  it('opens the distribution when credits are added from a row', async () => {
    canWrite.set(true);
    await load();
    const page = fixture.componentInstance;
    expect(page.activeTab()).toBe('balances');
    page.charge(student.student_id);
    expect(page.activeTab()).toBe('distribution');
  });
  it('shows no Market pools section without a V2 position, so V1 keeps working as it is', async () => {
    canWrite.set(true);
    await load();
    const page = fixture.componentInstance;
    expect(page.cohortFinances()).toBeNull();
    expect(page.marketPoolDetail()).toEqual({ kind: 'pending' });
    // Without the section no pool is read: a V1 cohort makes no V2 Market request.
    expect(page.marketPoolsVisible()).toBe(false);
    http.expectNone(request => request.url.includes('/market/pools'));
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('app-credit-market-pools'),
    ).toBeNull();
  });
  it('opens the tab a link asks for, and the balances otherwise', () => {
    expect(initialTab('institutional')).toBe('institutional');
    expect(initialTab('elsewhere')).toBe('balances');
    expect(initialTab(null)).toBe('balances');
  });
  it('leaves the row actions out in a course without budget, which the administration explains', async () => {
    canWrite.set(true);
    poolConfigured = false;
    await load();
    expect(text()).toContain('Todavía no podés distribuir créditos');
    expect(text()).not.toContain('Acciones');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('generic-table generic-button'),
    ).toBeNull();
  });
  it('chooses the student a professor came from on their detail, once', async () => {
    fixture.destroy();
    snapshot.queryParamMap = convertToParamMap({ student: student.student_id });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(CohortAiCreditsPageComponent);
    canWrite.set(true);
    await load();
    const administration = fixture.debugElement.query(
      By.directive(CourseCreditAdministrationComponent),
    ).componentInstance as CourseCreditAdministrationComponent;
    expect(administration.recipients()).toEqual([student.student_id]);
    // Used once: the parameter leaves the URL, so a reload does not choose the student again.
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ queryParams: { student: null }, replaceUrl: true }),
    );
    administration.clearSelection();
    tick();
    expect(administration.recipients()).toEqual([]);
  });
  it('chooses the student from their detail only after leaving the parameter, which moves the focus', async () => {
    fixture.destroy();
    snapshot.queryParamMap = convertToParamMap({ student: student.student_id });
    let navigated!: (done: boolean) => void;
    vi.spyOn(TestBed.inject(Router), 'navigate').mockReturnValue(
      new Promise<boolean>(resolve => (navigated = resolve)),
    );
    fixture = TestBed.createComponent(CohortAiCreditsPageComponent);
    canWrite.set(true);
    await load();
    const administration = fixture.debugElement.query(
      By.directive(CourseCreditAdministrationComponent),
    ).componentInstance as CourseCreditAdministrationComponent;
    expect(administration.recipients()).toEqual([]);
    navigated(true);
    await settle();
    expect(administration.recipients()).toEqual([student.student_id]);
  });
  it('still chooses the student when leaving the parameter fails', async () => {
    fixture.destroy();
    snapshot.queryParamMap = convertToParamMap({ student: student.student_id });
    vi.spyOn(TestBed.inject(Router), 'navigate').mockRejectedValue(new Error('blocked'));
    const logged = vi
      .spyOn(TestBed.inject(LoggerService), 'error')
      .mockImplementation(() => undefined);
    fixture = TestBed.createComponent(CohortAiCreditsPageComponent);
    canWrite.set(true);
    await load();
    const administration = fixture.debugElement.query(
      By.directive(CourseCreditAdministrationComponent),
    ).componentInstance as CourseCreditAdministrationComponent;
    await settle();
    expect(logged).toHaveBeenCalled();
    expect(administration.recipients()).toEqual([student.student_id]);
  });
  it('does not choose the student when the page is gone before the navigation ends', async () => {
    fixture.destroy();
    snapshot.queryParamMap = convertToParamMap({ student: student.student_id });
    let navigated!: (done: boolean) => void;
    vi.spyOn(TestBed.inject(Router), 'navigate').mockReturnValue(
      new Promise<boolean>(resolve => (navigated = resolve)),
    );
    fixture = TestBed.createComponent(CohortAiCreditsPageComponent);
    canWrite.set(true);
    await load();
    const administration = fixture.debugElement.query(
      By.directive(CourseCreditAdministrationComponent),
    ).componentInstance as CourseCreditAdministrationComponent;
    const choose = vi.spyOn(administration, 'choose');
    fixture.destroy();
    navigated(true);
    await fixture.whenStable();
    expect(choose).not.toHaveBeenCalled();
  });
  it('chooses the student once the administration is editable again after the navigation', async () => {
    fixture.destroy();
    snapshot.queryParamMap = convertToParamMap({ student: student.student_id });
    let navigated!: (done: boolean) => void;
    vi.spyOn(TestBed.inject(Router), 'navigate').mockReturnValue(
      new Promise<boolean>(resolve => (navigated = resolve)),
    );
    fixture = TestBed.createComponent(CohortAiCreditsPageComponent);
    canWrite.set(true);
    await load();
    canWrite.set(false);
    await settle();
    navigated(true);
    await settle();
    canWrite.set(true);
    await settle();
    const administration = fixture.debugElement.query(
      By.directive(CourseCreditAdministrationComponent),
    ).componentInstance as CourseCreditAdministrationComponent;
    expect(administration.recipients()).toEqual([student.student_id]);
  });
  it('flags nobody without a credit account in a course without credit limits', async () => {
    tick();
    request(BASE).flush(summary);
    request(BASE + '/students').flush({
      ...students,
      items: students.items.map(item => ({
        ...item,
        availability: { ...item.availability, status: 'NOT_ENFORCED' },
      })),
    });
    await settle();
    const byId = new Map(fixture.componentInstance.filtered().map(row => [row.id, row]));
    expect(byId.get('student-without-records')).toMatchObject({ allocated: '—', alert: '' });
  });
  it('pages the credit table twenty students at a time and goes back to the first page on search', async () => {
    tick();
    request(BASE).flush(summary);
    const many = Array.from({ length: 24 }, (_, index) => ({
      ...students.items[0],
      student_id: 'student-' + String(index).padStart(2, '0'),
    }));
    request(BASE + '/students').flush({ ...students, items: many });
    await settle();
    const page = fixture.componentInstance;
    // Ana and Bruno are roster students without records here.
    expect(page.filtered()).toHaveLength(26);
    expect(page.rows()).toHaveLength(20);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('generic-pagination'),
    ).not.toBeNull();
    page.page.set(1);
    tick();
    expect(page.rows()).toHaveLength(6);
    page.search.set('bruno');
    tick();
    expect(page.page()).toBe(0);
    expect(page.rows().map(row => row['name'])).toEqual(['Bruno Díaz']);

    page.page.set(1);
    page.pageSize.set(10);
    tick();
    expect(page.pageSize()).toBe(10);
    expect(page.page()).toBe(0);
  });
  it('keeps the last balance with a notice on a temporary refresh failure and hides it on denial', async () => {
    await load();
    const page = fixture.componentInstance;
    page.refreshSummary();
    tick();
    request(BASE).flush({}, { status: 503, statusText: 'Unavailable' });
    await settle();
    expect(text()).toContain('No pudimos actualizar los créditos');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('app-credit-amount'),
    ).not.toBeNull();
    page.summary.reload();
    tick();
    request(BASE).flush({}, { status: 403, statusText: 'Denied' });
    await settle();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.course-balance app-credit-amount'),
    ).toBeNull();
    expect(text()).toContain('No tenés permiso para hacer esto.');
  });
  it.each([403, 503])(
    'handles a summary failure without leaking server detail or reading its value: %s',
    async status => {
      tick();
      request(BASE).flush({ detail: 'PRIVATE' }, { status, statusText: 'Failure' });
      request(BASE + '/students').flush(students);
      await settle();
      expect(text()).not.toContain('PRIVATE');
      expect(text()).toContain(
        status === 403
          ? 'No tenés permiso para hacer esto.'
          : 'El servicio no está respondiendo bien',
      );
    },
  );
  it('cancels old requests on cohort change and pauses on logout or explicitly disabled AI', async () => {
    tick();
    const old = request(BASE);
    const oldStudents = request(BASE + '/students');
    cohort.set({ id: 'other', aiEnabled: true });
    params.next(convertToParamMap({ cohortId: 'other' }));
    tick();
    expect(old.cancelled).toBe(true);
    expect(oldStudents.cancelled).toBe(true);
    const next = http.match(req => req.url.includes('/courses/other/'));
    expect(next).toHaveLength(2);
    subject.set(null);
    tick();
    await settle();
    expect(next.every(req => req.cancelled)).toBe(true);
    cohort.set({ id: 'other', aiEnabled: false });
    tick();
    expect(text()).toContain('Este curso no tiene IA habilitada');
  });
  it('warns about a progressively loaded roster and clamps the page after it shrinks', async () => {
    await load();
    const value = roster.value()!;
    roster.value.set({
      ...value,
      complete: false,
      pendingPages: 1,
      students: [
        ...value.students,
        ...Array.from({ length: 25 }, (_, i) => ({
          id: 'm' + i,
          userId: 's' + i,
          fullName: 'Student ' + i,
          email: '',
          role: 'STUDENT' as const,
          status: 'ACTIVE',
        })),
      ],
    });
    tick();
    expect(fixture.componentInstance.rosterIncomplete()).toBe(true);
    expect((fixture.nativeElement as HTMLElement).querySelector('generic-callout')).not.toBeNull();
    fixture.componentInstance.page.set(2);
    tick();
    expect(fixture.componentInstance.page()).toBe(2);
    roster.value.set(value);
    tick();
    expect(fixture.componentInstance.page()).toBe(0);
    expect(fixture.componentInstance.rosterIncomplete()).toBe(false);
  });
  it('searches students by name ignoring accents and says when nobody matches', async () => {
    await load();
    const page = fixture.componentInstance;
    page.search.set('ana perez');
    tick();
    expect(page.filtered().map(row => row.name)).toEqual(['Ana Pérez']);
    page.search.set('zzz');
    tick();
    expect(page.filtered()).toEqual([]);
    expect(text()).toContain('Ningún alumno de la lista coincide');
    http.expectNone(() => true);
  });
  it('refreshes only the summary automatically and leaves the roster and student pages alone', async () => {
    await load();
    const page = fixture.componentInstance;
    expect(text()).not.toContain('Actualizar datos');
    page.refreshSummary();
    tick();
    request(BASE).flush(summary);
    await settle();
    http.expectNone(req => req.url === BASE + '/students');
    expect(roster.reload).not.toHaveBeenCalled();
    expect(page.allLoaded()).toBe(true);
  });
  it('reads the student pages again only when the course balance changed', async () => {
    await load();
    const page = fixture.componentInstance;
    page.refreshSummary();
    tick();
    request(BASE).flush({
      ...summary,
      financial: {
        ...summary.financial,
        balance: {
          ...summary.financial.balance,
          consumed: { ...summary.financial.balance.consumed, exact_credits: '999999.000' },
        },
      },
    });
    // The re-read of the students stays open, so the test cannot wait for a stable page yet.
    await pending();
    request(BASE + '/students').flush(students);
    await settle();
    expect(roster.reload).not.toHaveBeenCalled();
    expect(page.allLoaded()).toBe(true);
  });
  it('ends loading with an error when the backend repeats a student cursor', async () => {
    tick();
    request(BASE).flush(summary);
    request(BASE + '/students').flush({ ...students, next_cursor: 'loop' });
    await pending();
    request(BASE + '/students').flush({ ...students, next_cursor: 'loop' });
    await settle();
    expect(fixture.componentInstance.cursor.studentsPage.error()).toBeTruthy();
    expect(fixture.componentInstance.cursor.studentsPage.isLoading()).toBe(false);
    http.expectNone(req => req.url === BASE + '/students');
    expect((fixture.nativeElement as HTMLElement).querySelector('generic-callout')).not.toBeNull();
  });
});
