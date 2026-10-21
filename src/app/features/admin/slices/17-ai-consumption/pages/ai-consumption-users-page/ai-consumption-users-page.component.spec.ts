import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { SKIP_ERROR_TOAST } from '../../../../../../core/interceptors/auth.interceptor';
import { ToastService } from '../../../../../../core/services/toast.service';

import { UsersConsumption } from '../../data-access/ai-consumption.models';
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
import { AiConsumptionUsersPageComponent } from './ai-consumption-users-page.component';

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
    },
  ): Promise<void> {
    valueSignal = signal<UsersConsumption | undefined>(data);
    errorSignal = signal<unknown>(undefined);
    loadingSignal = signal(false);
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
        {
          provide: AiConsumptionService,
          useValue: { usersResource: usersResourceSpy, setCourseBudget: setBudget },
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

  it('reads the students tab first with the page size fixed at 10', async () => {
    // GIVEN / WHEN
    await render(answer());

    // THEN
    expect(component.role()).toBe('STUDENT');
    expect(component.query().role).toBe('STUDENT');
    expect(component.query().size).toBe(10);
    expect(component.query().includeNonAi).toBe(false);
    expect(usersResourceSpy).toHaveBeenCalledTimes(1);
    expect(text()).toContain('Usuarios y total del curso');
    expect(text()).toContain('Alumnos');
    expect(text()).toContain('Profesores');
  });

  it('never sends a date range: the users query only carries role, page, size and course', async () => {
    // GIVEN / WHEN
    await render(answer());

    // THEN
    const query = component.query();
    expect('from' in query).toBe(false);
    expect('to' in query).toBe(false);
    expect(query.page).toBe(0);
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

  it('shows the professor fields as "No aplica" through the table', async () => {
    // GIVEN / WHEN
    valueSignal = signal<UsersConsumption | undefined>(
      answer({ role: 'PROFESSOR', items: [MOCK_PROFESSOR] }),
    );
    await render(answer({ role: 'PROFESSOR', items: [MOCK_PROFESSOR] }));
    component.role.set('PROFESSOR');
    fixture.detectChanges();

    // THEN
    expect(text()).toContain('No aplica');
  });

  it('treats an audited-away answer as an error, never as an empty page', async () => {
    // GIVEN / WHEN
    await render(answer());
    errorSignal.set(new HttpErrorResponse({ status: 403, error: { error: 'forbidden' } }));

    // THEN
    expect(component.isEmpty()).toBe(false);
    expect(component.problem()).not.toBeNull();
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

  it('hides the pager when every user fits in one page', async () => {
    // GIVEN / WHEN: two users, below the page size of 10
    await render(answer());

    // THEN
    expect(host().querySelector('generic-pagination')).toBeNull();
  });

  it('hides the pager when exactly 10 users fill the only page', async () => {
    // GIVEN / WHEN: the total matches the page size
    await render(answer({ page: { number: 0, size: 10, totalElements: 10, totalPages: 1 } }));

    // THEN
    expect(host().querySelector('generic-pagination')).toBeNull();
  });

  it('shows the pager once there are 11 users', async () => {
    // GIVEN / WHEN: one user more than a page holds
    await render(answer({ page: { number: 0, size: 10, totalElements: 11, totalPages: 2 } }));

    // THEN
    expect(host().querySelector('generic-pagination')).not.toBeNull();
  });

  it('renders the pager with the translated labels of the kit', async () => {
    // GIVEN / WHEN: more users than one page holds
    await render(answer({ page: { number: 0, size: 10, totalElements: 25, totalPages: 3 } }));

    // THEN: the kit draws its own summary in the user's language (no duplicate, no en/es mix)
    expect(host().querySelector('generic-pagination')).not.toBeNull();
    expect(text()).toContain('Mostrando');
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
    // for the ids of the page, and the table keeps the abbreviated ids until a name arrives.
    await render(answer());

    // THEN
    expect(userRequest).toHaveBeenCalledWith([STUDENT_UUID]);
    expect(text()).toContain('09819779\u2026');
    expect(component.problem()).toBeNull();
    expect(component.isEmpty()).toBe(false);
  });

  it('drops the pool overlay when a new page is requested', async () => {
    // GIVEN: a total was fixed, so the overlay holds an update for that course
    await render(answer());
    component.budgetCourse.set(COURSE_UUID);
    component.saveBudget({ totalUsd: '60.0000', reason: 'Reasigno' });
    expect(component.pools()[0].totalUsd).toBe('60.0000');

    // WHEN: the query changes (page number), the reset effect runs
    component.setPage(1);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    // THEN: the overlay is dropped, the page answer wins again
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

      // THEN: both rows show the person, the id stays as secondary data
      expect(text()).toContain('Ana María Pérez');
      expect(text()).toContain('Luis Gómez');
      expect(text()).toContain('09819779\u2026');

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

      // THEN: the lookup opts out of the global error toast, the row keeps "Usuario <id>" and
      // the page does not enter its error state
      expect(lookup.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
      expect(text()).toContain('Usuario 09819779\u2026');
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
      expect(text()).toContain('Usuario 09819779\u2026');
    });
  });
});
