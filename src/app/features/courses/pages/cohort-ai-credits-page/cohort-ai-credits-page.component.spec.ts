import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, type ParamMap } from '@angular/router';
import { Subject } from 'rxjs';
import { disclosureToggle } from '../../../../testing/disclosure.testing';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { caseConverterInterceptor } from '../../../../core/interceptors/case-converter.interceptor';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { fakeResource } from '../../../admin/slices/09-llm-providers/data-access/fake-resource.testing';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CourseAiConsumptionService } from '../../data-access/course-ai-consumption.service';
import type { CohortParticipantPageResponse } from '../../data-access/cohort-participant.models';
import summary from '../../testing/credits/professor-summary.json';
import students from '../../testing/credits/professor-students.json';
import student from '../../testing/credits/professor-student.json';
import history from '../../testing/credits/professor-history.json';
import { CohortAiCreditsPageComponent } from './cohort-ai-credits-page.component';
const BASE = '/api/llm/courses/' + summary.course_cohort_id + '/ai-consumption/credits';
describe('CohortAiCreditsPageComponent', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<CohortAiCreditsPageComponent>>;
  let http: HttpTestingController;
  const cohort = signal({ id: summary.course_cohort_id, aiEnabled: true });
  const subject = signal<string | null>('teacher');
  const canWrite = signal(false);
  let params: Subject<ParamMap>;
  beforeEach(async () => {
    cohort.set({ id: summary.course_cohort_id, aiEnabled: true });
    subject.set('teacher');
    canWrite.set(false);
    params = new Subject<ParamMap>();
    const part = {
      paramMap: params.asObservable(),
      snapshot: { paramMap: convertToParamMap({ cohortId: summary.course_cohort_id }) },
    };
    const roster = fakeResource<CohortParticipantPageResponse | undefined>({
      content: [
        {
          id: 'membership',
          userId: student.student_id,
          fullName: 'Ana Pérez',
          email: '',
          role: 'STUDENT',
          status: 'VALIDATED',
        },
      ],
      page: 0,
      size: 1,
      totalElements: 1,
      totalPages: 1,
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
          provide: CourseAiConsumptionService,
          useValue: { studentsRosterResource: (): typeof rosterResource => rosterResource },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CohortAiCreditsPageComponent);
  });
  afterEach(() => {
    http.verify({ ignoreCancelled: true });
    params.complete();
  });
  function tick(): void {
    fixture.detectChanges();
    TestBed.inject(ApplicationRef).tick();
  }
  async function settle(): Promise<void> {
    await fixture.whenStable();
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
    request(BASE + '/history').flush(history);
    await settle();
  }
  it('renders a read-only professor report with exact credits/USD, names from Courses and the agreed detail link', async () => {
    await load();
    expect(text()).toContain('no modificarlos');
    expect(text()).toContain('0,42000000 USD');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('app-course-credit-physical'),
    ).toBeNull();
    fixture.componentInstance.section.set('activity');
    tick();
    expect(text()).toContain('0,06010000 USD');
    fixture.componentInstance.section.set('students');
    tick();
    expect(text()).toContain('Ana Pérez');
    expect(text()).not.toContain('courseAiCredits.');
    const link = (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>(
      'a[href$="/students/' + student.student_id + '"]',
    );
    expect(link).not.toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('main')).toHaveLength(0);
    http.expectNone(req => req.method !== 'GET');
  });
  it('keeps Ver más after an empty candidate page and appends confirmed students', async () => {
    tick();
    request(BASE).flush(summary);
    request(BASE + '/history').flush(history);
    request(BASE + '/students').flush({
      ...students,
      items: [],
      unconfirmed_candidates: 1,
      next_cursor: 'opaque',
    });
    await settle();
    fixture.componentInstance.section.set('students');
    tick();
    expect(text()).toContain('La última página omitió 1');
    const button = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find(
      node => node.textContent?.includes('Ver más'),
    );
    expect(button).toBeDefined();
    button!.click();
    tick();
    const next = request(BASE + '/students');
    expect(next.request.params.get('cursor')).toBe('opaque');
    next.flush(students);
    await settle();
    expect(text()).toContain('Ana Pérez');
  });
  it('validates dates locally, keeps the current balance distinct from period activity, and sends the applied range', async () => {
    await load();
    const page = fixture.componentInstance;
    page.section.set('activity');
    tick();
    const filters = disclosureToggle(
      (fixture.nativeElement as HTMLElement).querySelector('generic-disclosure'),
    );
    filters!.click();
    tick();
    page.context.from.set('2026-10-23');
    page.context.to.set('2026-10-01');
    page.applyRange();
    tick();
    expect(page.context.rangeError()).toBe(true);
    expect(document.activeElement?.tagName).toBe('INPUT');
    http.expectNone(() => true);
    page.context.from.set('2026-10-01');
    page.context.to.set('2026-10-23');
    page.applyRange();
    tick();
    for (const url of [BASE, BASE + '/students', BASE + '/history']) {
      const q = request(url);
      expect(q.request.params.get('from')).toBe('2026-10-01');
      q.flush(url === BASE ? summary : url.endsWith('/students') ? students : history);
    }
    await settle();
    page.section.set('students');
    tick();
    expect(text()).toContain('El saldo es actual');
  });
  it.each([403, 503])(
    'handles a summary failure without leaking server detail or reading its value: %s',
    async status => {
      tick();
      request(BASE).flush({ detail: 'PRIVATE' }, { status, statusText: 'Failure' });
      request(BASE + '/students').flush(students);
      request(BASE + '/history').flush(history);
      await settle();
      expect(text()).not.toContain('PRIVATE');
      expect(text()).toContain(status === 403 ? 'No tenés acceso' : 'Reintentá en unos minutos');
    },
  );
  it('cancels old requests on cohort change and pauses on logout or explicitly disabled AI', async () => {
    tick();
    const old = request(BASE);
    const oldStudents = request(BASE + '/students');
    const oldHistory = request(BASE + '/history');
    cohort.set({ id: 'other', aiEnabled: true });
    params.next(convertToParamMap({ cohortId: 'other' }));
    tick();
    expect(old.cancelled).toBe(true);
    expect(oldStudents.cancelled).toBe(true);
    expect(oldHistory.cancelled).toBe(true);
    const next = http.match(req => req.url.includes('/courses/other/'));
    expect(next).toHaveLength(3);
    subject.set(null);
    tick();
    await settle();
    expect(next.every(req => req.cancelled)).toBe(true);
    cohort.set({ id: 'other', aiEnabled: false });
    tick();
    expect(text()).toContain('Este curso no tiene IA habilitada');
  });
  it('keeps the summary concise and preserves loaded history when switching sections', async () => {
    await load();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('app-course-credit-history'),
    ).toBeNull();
    fixture.componentInstance.section.set('activity');
    fixture.componentInstance.setActivityType('MOVEMENTS');
    tick();
    request(BASE + '/history').flush(history);
    await settle();
    expect(text()).toContain('Movimientos de créditos');
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('generic-tabs')).toHaveLength(1);
    expect(text()).toContain('Ajuste');
    fixture.componentInstance.section.set('students');
    tick();
    http.expectNone(() => true);
    expect(fixture.componentInstance.cursor.historyItems()).toHaveLength(history.items.length);
  });
  it('switches the credit student list to cards without refetching or resetting the cursor', async () => {
    await load();
    fixture.componentInstance.section.set('students');
    fixture.componentInstance.studentViewMode.set('cards');
    tick();
    http.expectNone(() => true);
    expect(
      (fixture.nativeElement as HTMLElement).querySelectorAll('.student-cards generic-card'),
    ).toHaveLength(students.items.length);
    expect(text()).toContain('Ana Pérez');
  });
});
