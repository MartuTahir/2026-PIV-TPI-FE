import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';
import { ToastService } from '../../../../../../core/services/toast.service';
import { AdminUsersService } from '../../../../data-access/admin-users.service';

import { UsersConsumption } from '../../data-access/ai-consumption.models';
import { AiConsumptionService } from '../../data-access/ai-consumption.service';
import {
  MOCK_COURSE_POOL,
  MOCK_PROFESSOR,
  MOCK_SET_BUDGET,
  MOCK_STUDENT,
  MOCK_USERS_PAGE,
  COURSE_UUID,
} from '../../data-access/ai-consumption-users.fixture';
import {
  AiConsumptionUsersPageComponent,
  directoryNameMap,
  isUuid,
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

describe('AiConsumptionUsersPageComponent', () => {
  let fixture: ComponentFixture<AiConsumptionUsersPageComponent>;
  let component: AiConsumptionUsersPageComponent;
  let valueSignal: ReturnType<typeof signal<UsersConsumption | undefined>>;
  let errorSignal: ReturnType<typeof signal<unknown>>;
  let loadingSignal: ReturnType<typeof signal<boolean>>;
  let reloaded: number;
  let setBudget: ReturnType<typeof vi.fn>;
  let toast: ReturnType<typeof vi.fn>;
  let usersResourceSpy: ReturnType<typeof vi.fn>;

  async function render(
    data: UsersConsumption,
    directory: () => unknown = () =>
      of([{ id: MOCK_STUDENT.userId, firstNames: 'Maria', lastNames: 'Garcia' }]),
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
    await TestBed.configureTestingModule({
      imports: [AiConsumptionUsersPageComponent],
      providers: [
        provideSpanishI18n(),
        {
          provide: AdminUsersService,
          useValue: { listUsers: directory },
        },
        {
          provide: AiConsumptionService,
          useValue: { usersResource: usersResourceSpy, setCourseBudget: setBudget },
        },
        { provide: ToastService, useValue: { success: toast } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(AiConsumptionUsersPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(() => {
    reloaded = 0;
    setBudget = vi.fn(() => of(MOCK_SET_BUDGET));
    toast = vi.fn();
  });

  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const text = (): string => (host().textContent ?? '').replace(/\s+/g, ' ').trim();

  it('reads the students tab first with the page size fixed at 50', async () => {
    // GIVEN / WHEN
    await render(answer());

    // THEN
    expect(component.role()).toBe('STUDENT');
    expect(component.query().role).toBe('STUDENT');
    expect(component.query().size).toBe(50);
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

  it('only filters by a complete and valid course UUID, and clears otherwise', async () => {
    // GIVEN / WHEN
    await render(answer());
    component.onCourseChange('abc');

    // THEN
    expect(component.courseCohortId()).toBeNull();
    expect(component.courseError()).not.toBe('');

    // AND WHEN: a full UUID is typed
    component.onCourseChange(COURSE_UUID);
    expect(component.courseCohortId()).toBe(COURSE_UUID);
    expect(component.courseError()).toBe('');

    // AND WHEN: cleared
    component.clearCourse();
    expect(component.courseCohortId()).toBeNull();
    expect(component.courseId()).toBe('');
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

    // THEN
    expect(reloaded).toBe(1);
  });

  it('shows loading while the request is in flight', async () => {
    // GIVEN / WHEN
    await render(answer());
    loadingSignal.set(true);
    fixture.detectChanges();

    // THEN
    expect(component.loading()).toBe(true);
  });

  it('renders the pager with the translated labels of the kit', async () => {
    // GIVEN / WHEN
    await render(answer());

    // THEN: the kit draws its own summary in the user's language (no duplicate, no en/es mix)
    expect(host().querySelector('generic-pagination')).not.toBeNull();
    expect(text()).toContain('Mostrando');
  });

  it('opens the budget drawer over the course of the pool card the ADMIN picked', async () => {
    // GIVEN / WHEN: the filter is empty, so the page-wide action falls back to the first pool
    await render(answer());
    component.openBudgetFor(COURSE_UUID);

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
    component.openBudgetFor('b');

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

  it('does nothing when there is no course yet to set', async () => {
    // GIVEN / WHEN
    await render(answer());
    component.budgetCourse.set('');
    component.saveBudget({ totalUsd: '10.0000', reason: 'nada' });

    // THEN
    expect(setBudget).not.toHaveBeenCalled();
  });

  it('resolves the names of the directory for the ids of the page', async () => {
    // GIVEN / WHEN
    await render(answer());

    // THEN
    const names = component.directoryNames();
    expect(names.get(MOCK_STUDENT.userId)).toBe('Maria Garcia');
  });

  it('survives a failure of the user directory and still renders the consumption', async () => {
    // GIVEN: the directory answers a 500; names are an ornament, never a gate
    await render(answer(), () =>
      throwError(() => new HttpErrorResponse({ status: 500, statusText: 'Server Error' })),
    );

    // THEN: no exception, the map stays empty and the page state remains readable
    expect(component.directoryNames().size).toBe(0);
    expect(component.isEmpty()).toBe(false);
    expect(component.problem()).toBeNull();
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
});

describe('isUuid', () => {
  it('accepts canonical UUIDs and rejects broken or incomplete ids', () => {
    // GIVEN / WHEN / THEN
    expect(isUuid('34f19b88-1065-4f46-813c-74cf47113115')).toBe(true);
    expect(isUuid('  09819779-7a70-424a-bb10-91a5e117498c  ')).toBe(true);
    expect(isUuid('abc')).toBe(false);
    expect(isUuid('34f19b88-1065-4f46')).toBe(false);
    expect(isUuid('')).toBe(false);
  });
});

describe('directoryNameMap', () => {
  const USERS = [
    { id: 'a', firstNames: 'Maria', lastNames: 'Garcia' },
    { id: 'b', firstNames: 'Juan', lastNames: 'Perez' },
  ];

  it('keeps only the users of the page and joins their names', () => {
    // WHEN
    const map = directoryNameMap(USERS, ['b']);

    // THEN
    expect(map.size).toBe(1);
    expect(map.get('b')).toBe('Juan Perez');
    expect(map.get('a')).toBeUndefined();
  });

  it('returns an empty map when there is no directory answer', () => {
    // WHEN / THEN
    expect(directoryNameMap([], ['a']).size).toBe(0);
  });
});
