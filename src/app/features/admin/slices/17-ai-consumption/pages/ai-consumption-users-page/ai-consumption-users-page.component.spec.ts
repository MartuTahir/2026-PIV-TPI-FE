import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { By } from '@angular/platform-browser';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { expect, it, vi } from 'vitest';

import { ApiError } from '../../../../../../core/models/problem-details.model';
import { SetCourseBudgetDrawerComponent } from '../../ui/set-course-budget-drawer/set-course-budget-drawer.component';
import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { SKIP_ERROR_TOAST } from '../../../../../../core/interceptors/auth.interceptor';
import { ToastService } from '../../../../../../core/services/toast.service';

import {
  AllUsersQuery,
  UserConsumption,
  UsersConsumption,
} from '../../data-access/ai-consumption.models';
import { AiConsumptionService } from '../../data-access/ai-consumption.service';
import {
  MOCK_COURSE_POOL,
  MOCK_PROFESSOR,
  MOCK_SET_BUDGET,
  MOCK_STUDENT,
  MOCK_USERS_PAGE,
  COURSE_UUID,
  PROFESSOR_UUID,
  STUDENT_UUID,
} from '../../data-access/ai-consumption-users.fixture';
import { AdminCourseCatalogService } from '../../../../data-access/admin-course-catalog.service';
import { CourseLookupService } from '../../../../data-access/course-lookup.service';
import { UserLookup, UserLookupService } from '../../../../data-access/user-lookup.service';
import {
  AiConsumptionUsersPageComponent,
  USERS_PAGE_SIZE,
} from './ai-consumption-users-page.component';

/** The resource the page reads. */
interface FakeResource {
  value: () => UsersConsumption | undefined;
  error: () => unknown;
  isLoading: () => boolean;
  hasValue: () => boolean;
  reload: () => void;
}

function answer(overrides: Partial<UsersConsumption> = {}): UsersConsumption {
  return {
    role: 'STUDENT',
    includeNonAi: false,
    estimated: true,
    items: [MOCK_STUDENT],
    coursePools: [MOCK_COURSE_POOL],
    page: MOCK_USERS_PAGE,
    ...overrides,
  };
}

/**
 * `count` students in the service order (highest consumption first): student 0 consumed the most,
 * the last one the least, and the calls grow the other way round.
 */
function students(count: number): UserConsumption[] {
  return Array.from({ length: count }, (_, index) => ({
    ...MOCK_STUDENT,
    userId: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    consumedUsd: `${count - index}.0000`,
    calls: index,
  }));
}

describe('AiConsumptionUsersPageComponent', () => {
  let fixture: ComponentFixture<AiConsumptionUsersPageComponent>;
  let component: AiConsumptionUsersPageComponent;
  let http: HttpTestingController;
  let valueSignal: ReturnType<typeof signal<UsersConsumption | undefined>>;
  let errorSignal: ReturnType<typeof signal<unknown>>;
  let loadingSignal: ReturnType<typeof signal<boolean>>;
  let reloaded: number;
  let setBudget: ReturnType<typeof vi.fn>;
  let toast: ReturnType<typeof vi.fn>;
  let usersResourceSpy: ReturnType<typeof vi.fn>;
  let userRequest: ReturnType<typeof vi.fn>;
  let userRetryFailed: ReturnType<typeof vi.fn>;

  async function render(
    data: UsersConsumption,
    options?: {
      realCourseLookup?: boolean;
      realUserLookup?: boolean;
      catalogNames?: [string, string][];
      /** URL the page opens on, e.g. with `?pools=list`. */
      url?: string;
    },
  ): Promise<void> {
    valueSignal = signal<UsersConsumption | undefined>(data);
    errorSignal = signal<unknown>(undefined);
    loadingSignal = signal(false);
    // The single query of the page: every row of the tab in one answer.
    usersResourceSpy = vi.fn((): FakeResource => ({
      value: () => valueSignal(),
      error: () => errorSignal(),
      isLoading: () => loadingSignal(),
      hasValue: () => true,
      reload: () => reloaded++,
    }));
    const moduleDef = TestBed.configureTestingModule({
      imports: [AiConsumptionUsersPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideSpanishI18n(),
        provideRouter([]),
        {
          provide: AiConsumptionService,
          useValue: { allUsersResource: usersResourceSpy, setCourseBudget: setBudget },
        },
        { provide: ToastService, useValue: { success: toast } },
        {
          provide: AdminCourseCatalogService,
          useValue: {
            names: signal(new Map(options?.catalogNames ?? [[COURSE_UUID, 'Programación IV']])),
            entries: signal([
              {
                id: COURSE_UUID,
                name: 'Programación IV',
                status: 'ACTIVE',
                startDate: '2026-03-02',
                endDate: '2026-07-10',
              },
            ]),
            ensureLoaded: vi.fn(),
          },
        },
      ],
    });
    userRequest = vi.fn();
    userRetryFailed = vi.fn();
    moduleDef.overrideComponent(AiConsumptionUsersPageComponent, {
      set: {
        providers: [
          options?.realCourseLookup
            ? CourseLookupService
            : {
                provide: CourseLookupService,
                useValue: {
                  names: signal(new Map<string, string>()),
                  request: vi.fn(),
                  label: vi.fn((id: string) => id),
                },
              },
          options?.realUserLookup
            ? UserLookupService
            : {
                provide: UserLookupService,
                useValue: {
                  users: signal(new Map<string, UserLookup>()),
                  request: userRequest,
                  retryFailed: userRetryFailed,
                },
              },
        ],
      },
    });
    await moduleDef.compileComponents();
    if (options?.url) {
      await TestBed.inject(Router).navigateByUrl(options.url);
    }
    fixture = TestBed.createComponent(AiConsumptionUsersPageComponent);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  }

  beforeEach(() => {
    reloaded = 0;
    setBudget = vi.fn(() => of(MOCK_SET_BUDGET));
    toast = vi.fn();
  });

  afterEach(() => {
    http?.verify();
  });

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (): string => (host().textContent ?? '').replace(/\s+/g, ' ').trim();
  /** Query the page sends: the function it handed the service. */
  const sentQuery = (): AllUsersQuery | undefined =>
    (usersResourceSpy.mock.calls[0][0] as () => AllUsersQuery | undefined)();
  /** Ids of the rows the table on screen draws, in order. */
  const shownIds = (): string[] => component.pageItems().map(item => item.userId);

  it('render_header_keepsTitleAndDescriptionTogetherInOneBlock', async () => {
    // GIVEN
    const data = answer();

    // WHEN
    await render(data);

    // THEN: both live in one header, so the page gap does not split them
    const head = host().querySelector('header.page-head');
    expect(head?.querySelector('generic-title')?.textContent).toContain(
      'Usuarios y total del curso',
    );
    expect(head?.querySelector('.lede')).not.toBeNull();
  });

  describe('view of the course pools', () => {
    it('render_noViewInTheUrl_showsThePoolsAsCards', async () => {
      // GIVEN
      const data = answer();

      // WHEN
      await render(data);

      // THEN
      expect(component.poolsView()).toBe('cards');
      expect(host().querySelector('app-course-pools generic-card')).not.toBeNull();
    });

    it('render_poolsListInTheUrl_showsThePoolsAsATable', async () => {
      // GIVEN
      const data = answer();

      // WHEN
      await render(data, { url: '/?pools=list' });

      // THEN
      expect(component.poolsView()).toBe('list');
      expect(host().querySelector('app-course-pools table')).not.toBeNull();
    });

    it('setPoolsView_adminPicksTheTable_keepsItInTheUrlWithoutAHistoryEntry', async () => {
      // GIVEN
      await render(answer());
      const router = TestBed.inject(Router);
      const navigate = vi.spyOn(router, 'navigate');

      // WHEN
      component.setPoolsView('list');
      await fixture.whenStable();
      fixture.detectChanges();

      // THEN
      const extras = navigate.mock.calls[0][1];
      expect(extras?.replaceUrl).toBe(true);
      expect(extras?.queryParamsHandling).toBe('merge');
      expect(router.url).toContain('pools=list');
      expect(component.poolsView()).toBe('list');
    });
  });

  it('render_firstVisit_readsStudentsTabWithTenRowsPerPage', async () => {
    // GIVEN
    const data = answer();

    // WHEN
    await render(data);

    // THEN: one query for every row of the tab; the page pages it ten at a time
    expect(component.role()).toBe('STUDENT');
    expect(component.pageSize()).toBe(10);
    expect(usersResourceSpy).toHaveBeenCalledTimes(1);
    expect(sentQuery()).toEqual({
      role: 'STUDENT',
      courseCohortId: undefined,
      includeNonAi: false,
    });
    expect(text()).toContain('Usuarios y total del curso');
    expect(text()).toContain('Alumnos');
    expect(text()).toContain('Profesores');
  });

  it('query_anyTab_carriesNoDateRangeNorPage', async () => {
    // GIVEN
    const data = answer();

    // WHEN
    await render(data);

    // THEN: the service is asked for every row; paging happens on screen
    const query = component.query();
    expect(Object.keys(query).sort()).toEqual(['courseCohortId', 'includeNonAi', 'role']);
  });

  describe('sort arrows', () => {
    it('pageItems_noArrowPicked_keepsTheServiceOrderTenAtATime', async () => {
      // GIVEN
      const data = answer({ items: students(25) });

      // WHEN
      await render(data);

      // THEN
      expect(component.pageItems().length).toBe(10);
      expect(component.pageItems()[0].consumedUsd).toBe('25.0000');
      expect(component.totalPages()).toBe(3);
    });

    it('setSort_costAscending_bringsTheCheapestOfEveryPageToTheFirstOne', async () => {
      // GIVEN: the cheapest student comes last from the service, on page 3
      await render(answer({ items: students(25) }));
      component.setPage(2);

      // WHEN
      component.setSort({ key: 'consumed', direction: 'asc' });
      fixture.detectChanges();

      // THEN: it is first, and the screen goes back to page one
      expect(component.page()).toBe(0);
      expect(
        component
          .pageItems()
          .map(item => item.consumedUsd)
          .slice(0, 3),
      ).toEqual(['1.0000', '2.0000', '3.0000']);
    });

    it('setSort_callsDescending_showsTheMostCallsFirst', async () => {
      // GIVEN
      await render(answer({ items: students(25) }));

      // WHEN
      component.setSort({ key: 'calls', direction: 'desc' });
      fixture.detectChanges();

      // THEN
      expect(component.pageItems()[0].calls).toBe(24);
      expect(shownIds().length).toBe(10);
    });

    it('sortChange_adminClicksAHeaderOfTheTable_sortsEveryRow', async () => {
      // GIVEN
      await render(answer({ items: students(25) }));
      const header = Array.from(host().querySelectorAll<HTMLButtonElement>('th button')).find(
        button => button.textContent?.includes('Consumido'),
      )!;

      // WHEN: first click, smallest first
      header.click();
      fixture.detectChanges();

      // THEN
      expect(component.sort()).toEqual({ key: 'consumed', direction: 'asc' });
      expect(component.pageItems()[0].consumedUsd).toBe('1.0000');
    });

    it('selectRole_otherTab_dropsTheArrowAndGoesBackToTheServiceOrder', async () => {
      // GIVEN
      await render(answer({ items: students(25) }));
      component.setSort({ key: 'calls', direction: 'asc' });

      // WHEN
      component.selectRole('PROFESSOR');

      // THEN
      expect(component.sort()).toBeNull();
    });
  });

  describe('course filter', () => {
    const picker = (): HTMLInputElement =>
      host().querySelector<HTMLInputElement>('app-course-picker input')!;

    it('is picked by name from the list of courses, never typed as an identifier', async () => {
      // GIVEN / WHEN
      await render(answer());

      // THEN
      expect(host().querySelector('app-course-picker')).not.toBeNull();
      expect(text()).not.toContain('UUID');
      picker().click();
      fixture.detectChanges();
      expect(
        Array.from(host().querySelectorAll('[role="option"]')).map(o => o.textContent?.trim()),
      ).toEqual(['Todos los cursos', 'Programación IV']);
    });

    it('starts with every course', async () => {
      // GIVEN / WHEN
      await render(answer());

      // THEN
      expect(component.courseCohortId()).toBeNull();
      expect(picker().value).toBe('Todos los cursos');
    });

    it('filters by the course picked and returns to page one', async () => {
      // GIVEN
      await render(answer());
      component.page.set(2);

      // WHEN: the admin picks a course from the list
      picker().click();
      fixture.detectChanges();
      Array.from(host().querySelectorAll<HTMLElement>('[role="option"]'))
        .find(option => option.textContent?.trim() === 'Programación IV')!
        .click();
      fixture.detectChanges();

      // THEN
      expect(component.courseCohortId()).toBe(COURSE_UUID);
      expect(component.query().courseCohortId).toBe(COURSE_UUID);
      expect(component.page()).toBe(0);
    });

    it('goes back to every course when the whole platform is picked', async () => {
      // GIVEN
      await render(answer());
      component.onCourseChange(COURSE_UUID);

      // WHEN
      component.onCourseChange('');

      // THEN
      expect(component.courseCohortId()).toBeNull();
      expect(component.query().courseCohortId).toBeUndefined();
    });
  });

  it('switching tab keeps the course and returns to page one', async () => {
    // GIVEN
    await render(answer());
    component.courseCohortId.set(COURSE_UUID);
    component.page.set(2);

    // WHEN
    component.selectRole('PROFESSOR');

    // THEN
    expect(component.role()).toBe('PROFESSOR');
    expect(component.page()).toBe(0);
    expect(component.courseCohortId()).toBe(COURSE_UUID);
  });

  describe('professors tab', () => {
    /** Renders the page with a professors answer; the tab is not picked yet. */
    async function renderWithProfessors(overrides: Partial<UsersConsumption> = {}): Promise<void> {
      await render(answer({ role: 'PROFESSOR', items: [MOCK_PROFESSOR], ...overrides }));
    }

    /** Picks the professors tab and renders it. */
    function showProfessors(): void {
      component.selectRole('PROFESSOR');
      fixture.detectChanges();
    }

    it('selectRole_professors_pagesTenRowsLikeTheStudentsTab', async () => {
      // GIVEN
      await renderWithProfessors();

      // WHEN
      showProfessors();

      // THEN
      expect(component.pageSize()).toBe(USERS_PAGE_SIZE);
      expect(component.query().role).toBe('PROFESSOR');
    });

    it('selectRole_professors_showsProfessorsTableWithoutAllocationColumns', async () => {
      // GIVEN
      await renderWithProfessors();

      // WHEN
      showProfessors();

      // THEN
      expect(host().querySelector('app-professors-table')).not.toBeNull();
      expect(host().querySelector('app-users-table')).toBeNull();
      expect(text()).not.toContain('No aplica');
      expect(text()).toContain('Ver detalle');
    });

    it('openDetail_professorWithTwoCourses_addsEveryCourseOfTheRowsWithoutAnotherRequest', async () => {
      // GIVEN: the professor has a row per course in the answer of the tab
      const secondCourse = {
        ...MOCK_PROFESSOR,
        courseCohortId: 'c0ffee00-0000-4000-8000-000000000002',
        consumedUsd: '2.0000',
      };
      await renderWithProfessors({ items: [MOCK_PROFESSOR, secondCourse] });
      showProfessors();

      // WHEN
      component.openDetail(PROFESSOR_UUID);
      fixture.detectChanges();

      // THEN: the detail comes from the rows the page already holds
      expect(usersResourceSpy).toHaveBeenCalledTimes(1);
      expect(component.detail()?.consumedUsd).toBe('10.0000');
      expect(component.detail()?.courses.length).toBe(2);
      expect(document.body.textContent).toContain('Historial mensual');
    });

    it('openDetail_professorNotInTheRows_showsEmptyState', async () => {
      // GIVEN: an answer without that professor
      const other = { ...MOCK_PROFESSOR, userId: 'b2c3d4e5-0000-4000-8000-000000000002' };
      await renderWithProfessors({ items: [other] });
      showProfessors();

      // WHEN
      component.openDetail(PROFESSOR_UUID);
      fixture.detectChanges();

      // THEN
      expect(component.detail()).toBeNull();
      expect(document.body.textContent).toContain('Sin consumo para mostrar');
    });

    it('selectRole_studentsWhileDetailOpen_closesTheDetail', async () => {
      // GIVEN
      await renderWithProfessors();
      showProfessors();
      component.openDetail(PROFESSOR_UUID);

      // WHEN
      component.selectRole('STUDENT');

      // THEN
      expect(component.detailUserId()).toBeNull();
      expect(component.detail()).toBeNull();
    });

    it('setPage_anotherPage_movesFocusToTheStartOfTheList', async () => {
      // GIVEN
      await renderWithProfessors({ items: students(30) });
      showProfessors();

      // WHEN
      component.setPage(1);

      // THEN
      expect(document.activeElement).toBe(host().querySelector('.list'));
    });
  });

  it('treats an audited-away answer as an error, never as an empty page', async () => {
    // GIVEN / WHEN
    await render(answer());
    errorSignal.set(new HttpErrorResponse({ status: 403, error: { error: 'forbidden' } }));

    // THEN
    expect(component.isEmpty()).toBe(false);
    expect(component.problem()).not.toBeNull();
  });

  it('reads a 404 as the view switched off by the service, not as a failure', async () => {
    // GIVEN / WHEN
    await render(answer());
    errorSignal.set(new HttpErrorResponse({ status: 404, error: { status: 404 } }));
    fixture.detectChanges();

    // THEN
    expect(component.viewDisabled()).toBe(true);
    expect(text()).toContain('Vista por usuario deshabilitada');
  });

  it('considers a page without rows empty, and an error is not empty', async () => {
    // GIVEN / WHEN
    await render(answer({ items: [] }));

    // THEN
    expect(component.isEmpty()).toBe(true);

    // AND WHEN: an error replaces the answer
    errorSignal.set(new Error('boom'));
    expect(component.isEmpty()).toBe(false);
  });

  it('reloads the resource from the shared retry', async () => {
    // GIVEN / WHEN
    await render(answer());
    component.reload();

    // THEN: the page and the user names that failed are both asked again
    expect(reloaded).toBe(1);
    expect(userRetryFailed).toHaveBeenCalledTimes(1);
  });

  it('shows loading while the request is in flight', async () => {
    // GIVEN / WHEN
    await render(answer());
    loadingSignal.set(true);
    fixture.detectChanges();

    // THEN
    expect(component.loading()).toBe(true);
  });

  it('render_moreRowsThanOnePage_showsPagerWithTranslatedLabels', async () => {
    // GIVEN: more rows than one page
    const data = answer({ items: students(120) });

    // WHEN
    await render(data);

    // THEN: the kit draws its own summary in the user's language (no duplicate, no en/es mix)
    const pager = host().querySelector('.pager-row generic-pagination');
    expect(pager).not.toBeNull();
    expect(text()).toContain('Mostrando');
    expect(text()).toContain('120');
    expect(pager!.querySelector('nav')?.getAttribute('aria-label')).toBe('Paginación de usuarios');
  });

  it('render_everyRowFitsInOnePage_hidesThePager', async () => {
    // GIVEN
    const data = answer();

    // WHEN
    await render(data);

    // THEN: no wrapper either, so its top padding leaves no empty gap under the table
    expect(host().querySelector('generic-pagination')).toBeNull();
    expect(host().querySelector('.pager-row')).toBeNull();
  });

  it('render_moreRowsThanOnePage_placesThePagerRightAfterTheList', async () => {
    // GIVEN: more rows than one page
    const data = answer({ items: students(120) });

    // WHEN
    await render(data);

    // THEN: the pager wrapper follows the list, so its padding is what separates it from the table
    const list = host().querySelector('.list');
    expect(list?.nextElementSibling?.classList.contains('pager-row')).toBe(true);
  });

  it('hides the pager when exactly 10 users fill the only page', async () => {
    // GIVEN / WHEN: the rows match the page size
    await render(answer({ items: students(10) }));

    // THEN
    expect(host().querySelector('generic-pagination')).toBeNull();
  });

  it('shows the pager once there are 11 users', async () => {
    // GIVEN / WHEN: one user more than a page holds
    await render(answer({ items: students(11) }));

    // THEN
    expect(host().querySelector('generic-pagination')).not.toBeNull();
  });

  it('opens the budget drawer over the course of the pool card the ADMIN picked', async () => {
    // GIVEN / WHEN: the filter is empty, so the page-wide action falls back to the first pool
    await render(answer());
    component.openBudget(COURSE_UUID);

    // THEN
    expect(component.budgetOpen()).toBe(true);
    expect(component.budgetCourse()).toBe(COURSE_UUID);
  });

  it('falls back to the filtered course when the page-wide action is used', async () => {
    // GIVEN / WHEN
    await render(answer());
    component.courseCohortId.set(COURSE_UUID);
    component.openBudget();

    // THEN
    expect(component.budgetCourse()).toBe(COURSE_UUID);
  });

  it('sends the payload, replaces the pool and announces the success', async () => {
    // GIVEN / WHEN
    await render(answer());
    component.budgetCourse.set(COURSE_UUID);
    component.saveBudget({ totalUsd: '60.0000', reason: 'Reasigno' });

    // THEN
    expect(setBudget).toHaveBeenCalledWith(COURSE_UUID, {
      totalUsd: '60.0000',
      reason: 'Reasigno',
    });
    expect(component.pools()[0].totalUsd).toBe('60.0000');
    expect(component.budgetOpen()).toBe(false);
    expect(toast).toHaveBeenCalled();
  });

  it('applies the returned budget to the course that was sent, not to the one on screen', async () => {
    // GIVEN: the ADMIN sends the total of course A ...
    await render(answer());
    component.budgetCourse.set(COURSE_UUID);
    component.saveBudget({ totalUsd: '60.0000', reason: 'A' });

    // AND: switches to course B before the answer arrives
    component.budgetCourse.set('b');
    component.openBudget('b');

    // THEN: the answer updates the pool of A, never B
    expect(component.pools()[0].totalUsd).toBe('60.0000');
    expect(component.pools()[0].courseCohortId).toBe(COURSE_UUID);
  });

  it('shows the minimum accepted amount when the service refuses the total', async () => {
    // GIVEN
    setBudget.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { error: 'invalid_amount', minimumUsd: '20.0000' },
          }),
      ),
    );

    // WHEN
    await render(answer());
    component.budgetCourse.set(COURSE_UUID);
    component.saveBudget({ totalUsd: '10.0000', reason: 'poco' });

    // THEN
    expect(component.budgetMinimum()).toBe('20.0000');
    expect(component.budgetSending()).toBe(false);
    expect(component.budgetError()).toBe('');
  });

  it('shows a generic failure for a forbidden or unavailable answer', async () => {
    // GIVEN
    setBudget.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 403, error: { error: 'forbidden' } })),
    );

    // WHEN
    await render(answer());
    component.budgetCourse.set(COURSE_UUID);
    component.saveBudget({ totalUsd: '10.0000', reason: 'poco' });

    // THEN
    expect(component.budgetError()).toBe('No se pudo fijar el total del curso.');
    expect(component.budgetMinimum()).toBeNull();
    expect(component.budgetSending()).toBe(false);
  });

  it('never leaves the drawer stuck: after a failed save it can be closed and reopened', async () => {
    // GIVEN: a save that fails while the drawer is open
    await render(answer());
    setBudget.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    component.openBudget(COURSE_UUID);
    component.saveBudget({ totalUsd: '10.0000', reason: 'x' });
    fixture.detectChanges();
    expect(component.budgetOpen()).toBe(true);
    expect(component.budgetSending()).toBe(false);

    // WHEN: the ADMIN closes it and opens another course
    component.closeBudget();
    component.openBudget('b');

    // THEN: it opens again with a clean error, never stuck
    expect(component.budgetOpen()).toBe(true);
    expect(component.budgetError()).toBe('');
  });

  it('does nothing when there is no course yet to set', async () => {
    // GIVEN / WHEN
    await render(answer());
    component.budgetCourse.set('');
    component.saveBudget({ totalUsd: '10.0000', reason: 'nada' });

    // THEN
    expect(setBudget).not.toHaveBeenCalled();
  });

  it('renders the users table without fetching the whole directory', async () => {
    // GIVEN / WHEN: the page never lists the whole users directory; it only asks users-service
    // for the ids of the page, and the table says "Usuario sin nombre" until a name arrives.
    await render(answer());

    // THEN
    expect(userRequest).toHaveBeenCalledWith([STUDENT_UUID]);
    expect(text()).toContain('Usuario sin nombre');
    expect(component.problem()).toBeNull();
    expect(component.isEmpty()).toBe(false);
  });

  it('poolsOverlay_otherPageOfTheSameAnswer_keepsTheFixedTotal', async () => {
    // GIVEN: a total was fixed, so the overlay holds an update for that course
    await render(answer({ items: students(25) }));
    component.budgetCourse.set(COURSE_UUID);
    component.saveBudget({ totalUsd: '60.0000', reason: 'Reasigno' });

    // WHEN: only the page on screen changes; nothing is asked again
    component.setPage(1);
    fixture.detectChanges();
    await fixture.whenStable();

    // THEN
    expect(component.pools()[0].totalUsd).toBe('60.0000');
  });

  it('poolsOverlay_newAnswerForAnotherCourse_dropsTheFixedTotal', async () => {
    // GIVEN: a total was fixed, so the overlay holds an update for that course
    await render(answer());
    component.budgetCourse.set(COURSE_UUID);
    component.saveBudget({ totalUsd: '60.0000', reason: 'Reasigno' });
    expect(component.pools()[0].totalUsd).toBe('60.0000');

    // WHEN: the query changes, the reset effect runs
    component.onCourseChange(COURSE_UUID);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    // THEN: the overlay is dropped, the answer wins again
    expect(component.pools()[0].totalUsd).toBe(MOCK_COURSE_POOL.totalUsd);
  });

  it('never opens a drawer while another total is being saved', async () => {
    // GIVEN: a submission is in flight
    await render(answer());
    component.budgetSending.set(true);

    // WHEN: the ADMIN tries to open another card
    component.openBudget(COURSE_UUID);

    // THEN: nothing happens, the drawer of the in-flight course is not replaced
    expect(component.budgetOpen()).toBe(false);
  });

  it('resolves the course names of the pool cards, table and budget drawer from T02', async () => {
    // GIVEN / WHEN: the page loads with a course pool and a user in that course
    await render(answer(), { realCourseLookup: true, catalogNames: [] });
    http
      .expectOne(`/api/course/course-cohorts/${COURSE_UUID}`)
      .flush({ courseBaseName: 'Programación IV' });
    component.openBudget(COURSE_UUID);
    fixture.detectChanges();

    // THEN: the pool card, the users table and the drawer display the resolved course name, and no duplicate lookup is sent
    expect(host().querySelector('.pool-course')?.textContent?.trim()).toBe('Programación IV');
    expect(text()).toContain('Programación IV');
    expect(host().querySelector('.read-only-course .value')?.textContent?.trim()).toBe(
      'Programación IV',
    );
  });

  describe('user names', () => {
    const profileUrl = (id: string): string => `/api/users/profile/${id}`;

    it('asks users-service once for each user of the page and shows the resolved name', async () => {
      // GIVEN / WHEN: a page with a student and a professor
      await render(answer({ items: [MOCK_STUDENT, MOCK_PROFESSOR] }), { realUserLookup: true });
      http
        .expectOne(profileUrl(STUDENT_UUID))
        .flush({ id: STUDENT_UUID, firstNames: 'Ana María', lastNames: 'Pérez', email: null });
      http
        .expectOne(profileUrl(PROFESSOR_UUID))
        .flush({ id: PROFESSOR_UUID, firstNames: 'Luis', lastNames: 'Gómez', email: null });
      fixture.detectChanges();

      // THEN: both rows show the person, never the id
      expect(text()).toContain('Ana María Pérez');
      expect(text()).toContain('Luis Gómez');
      expect(text()).not.toContain('09819779');

      // WHEN: the same page answers again
      valueSignal.set(answer({ items: [MOCK_STUDENT, MOCK_PROFESSOR] }));
      fixture.detectChanges();

      // THEN: the ids already resolved are not asked again
      http.expectNone(profileUrl(STUDENT_UUID));
      http.expectNone(profileUrl(PROFESSOR_UUID));
    });

    it('keeps the fallback without breaking the page when the lookup fails, and retries on reload', async () => {
      // GIVEN: users-service fails for the student
      await render(answer(), { realUserLookup: true });
      const lookup = http.expectOne(profileUrl(STUDENT_UUID));
      lookup.flush(null, { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      // THEN: the lookup opts out of the global error toast, the row keeps "Usuario sin nombre" and
      // the page does not enter its error state
      expect(lookup.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
      expect(text()).toContain('Usuario sin nombre');
      expect(component.problem()).toBeNull();

      // WHEN: the ADMIN reloads the page
      component.reload();

      // THEN: the failed name is asked again and shows once it arrives
      http
        .expectOne(profileUrl(STUDENT_UUID))
        .flush({ id: STUDENT_UUID, firstNames: 'Ana María', lastNames: 'Pérez', email: null });
      fixture.detectChanges();
      expect(text()).toContain('Ana María Pérez');
    });

    it('does not ask again for an account users-service does not know', async () => {
      // GIVEN: users-service has no such account
      await render(answer(), { realUserLookup: true });
      http
        .expectOne(profileUrl(STUDENT_UUID))
        .flush(null, { status: 404, statusText: 'Not Found' });
      fixture.detectChanges();

      // WHEN
      component.reload();

      // THEN: a 404 is final, the fallback stays
      http.expectNone(profileUrl(STUDENT_UUID));
      expect(text()).toContain('Usuario sin nombre');
    });
  });

  it.each([
    {
      error: 'invalid_amount',
      parameter: undefined,
      field: 'amount',
      text: 'El monto no es válido',
    },
    {
      error: 'invalid_parameter',
      parameter: 'total_usd',
      field: 'amount',
      text: 'El monto no es válido',
    },
    {
      error: 'invalid_parameter',
      parameter: 'totalUsd',
      field: 'amount',
      text: 'El monto no es válido',
    },
    { error: 'invalid_parameter', parameter: 'reason', field: 'reason', text: 'Revisá el motivo' },
    {
      error: 'invalid_parameter',
      parameter: 'unknown_field',
      field: 'general',
      text: 'Revisá el total y el motivo',
    },
    {
      error: undefined,
      parameter: undefined,
      field: 'general',
      text: 'Revisá el total y el motivo',
    },
  ])(
    'explains a 422 on $field using contract fields rather than raw backend detail',
    async problem => {
      await render(answer());
      component.openBudget(COURSE_UUID);
      const before = component.pools()[0];
      setBudget.mockReturnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 422,
              error: { ...problem, detail: 'Internal database error: private data' },
            }),
        ),
      );
      component.saveBudget({ totalUsd: '10.0000', reason: 'Asignación del curso' });
      const feedback =
        problem.field === 'amount'
          ? component.budgetAmountError()
          : problem.field === 'reason'
            ? component.budgetReasonError()
            : component.budgetError();
      expect(feedback).toContain(problem.text);
      expect(feedback).not.toContain('Internal database');
      expect(feedback).not.toContain('unknown_field');
      expect(component.budgetOpen()).toBe(true);
      expect(component.budgetSending()).toBe(false);
      expect(component.pools()[0]).toEqual(before);
      expect(toast).not.toHaveBeenCalled();
    },
  );

  it('reads the reason rejection when the auth interceptor wraps the problem', async () => {
    await render(answer());
    component.openBudget(COURSE_UUID);
    setBudget.mockReturnValue(
      throwError(
        () =>
          new ApiError(
            {
              type: 'urn:tpi:llm:problem:invalid-parameter',
              status: 422,
              title: 'Parámetro inválido',
              detail: 'reason es obligatorio',
              instance: '',
              requestId: 'request-1',
              ...{ error: 'invalid_parameter', parameter: 'reason' },
            },
            null,
          ),
      ),
    );
    component.saveBudget({ totalUsd: '20.0000', reason: 'Asignación' });
    expect(component.budgetReasonError()).toContain('obligatorio');
    expect(component.budgetAmountError()).toBe('');
    expect(component.budgetError()).toBe('');
  });

  it('clears only the edited field rejection and resets feedback when another course is opened', async () => {
    await render(answer());
    component.budgetAmountError.set('Monto inválido');
    component.budgetReasonError.set('Motivo inválido');
    component.budgetError.set('Revisá los datos');
    component.clearBudgetFieldError('amount');
    expect(component.budgetAmountError()).toBe('');
    expect(component.budgetReasonError()).toBe('Motivo inválido');
    expect(component.budgetError()).toBe('');
    component.clearBudgetFieldError('reason');
    expect(component.budgetReasonError()).toBe('');
    component.budgetAmountError.set('Monto inválido');
    component.budgetReasonError.set('Motivo inválido');
    component.openBudget('another-course');
    expect(component.budgetAmountError()).toBe('');
    expect(component.budgetReasonError()).toBe('');
  });

  it('preserves a rejected draft and saves the corrected total through the drawer confirmation', async () => {
    await render(answer());
    component.openBudget(COURSE_UUID);
    fixture.detectChanges();
    const drawerElement = fixture.debugElement.query(By.directive(SetCourseBudgetDrawerComponent));
    const drawer = drawerElement.componentInstance as SetCourseBudgetDrawerComponent;
    const host = drawerElement.nativeElement as HTMLElement;
    drawer.amount.set('15');
    drawer.reason.set('Asignación del curso');
    const clickButton = (label: string): void => {
      const button = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find(item =>
        item.textContent?.includes(label),
      );
      if (!button) throw new Error(`Missing button: ${label}`);
      button.click();
      fixture.detectChanges();
    };
    setBudget
      .mockReturnValueOnce(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 422,
              error: { error: 'invalid_amount', minimumUsd: '20.0000' },
            }),
        ),
      )
      .mockReturnValueOnce(of({ ...MOCK_SET_BUDGET, totalUsd: '20.0000' }));
    const before = component.pools()[0];
    fixture.detectChanges();
    clickButton('Guardar total');
    clickButton('Confirmar total');
    await fixture.whenStable();
    expect(component.budgetOpen()).toBe(true);
    expect(component.pools()[0]).toEqual(before);
    expect(drawer.amount()).toBe('15');
    expect(drawer.reason()).toBe('Asignación del curso');
    expect(host.textContent).toContain('US$ 20,00');
    const input = host.querySelector<HTMLInputElement>('generic-input input');
    if (!input) throw new Error('Missing total input');
    expect(document.activeElement).toBe(input);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(toast).not.toHaveBeenCalled();
    input.value = '20.0000';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(drawer.amountError()).toBe('');
    clickButton('Guardar total');
    clickButton('Confirmar total');
    expect(setBudget).toHaveBeenLastCalledWith(COURSE_UUID, {
      totalUsd: '20.0000',
      reason: 'Asignación del curso',
    });
    expect(component.pools()[0].totalUsd).toBe('20.0000');
    expect(component.budgetOpen()).toBe(false);
    expect(toast).toHaveBeenCalledOnce();
  });
});
