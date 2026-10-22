import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { ResourceRef, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { provideSpanishI18n, spanishI18n } from '../../../../core/i18n/i18n-testing';
import { AuthService } from '../../../../core/auth/auth.service';
import { ExternalGroupsService } from '../../../notifications/data-access/services/external-groups.service';
import { ToastService } from '../../../../core/services/toast.service';
import { nameConflict } from '../../data-access/http-error.testing';
import { User } from '../../../auth/data-access/auth.models';
import { AccountingService } from '../../../accounting/data-access/accounting.service';
import {
  CourseBaseResponse,
  CreateCourseBaseRequest,
  InstitutionResponse,
} from '../../data-access/course-base.models';
import {
  CohortStatus,
  CourseCohortItem,
  CourseCohortPageResponse,
  CourseCohortResponse,
  CreateCourseCohortRequest,
} from '../../data-access/course-cohort.models';
import { CourseCohortDetail } from '../../data-access/cohort-detail.models';
import { CohortTeachingStaff } from '../../data-access/cohort-tutors.util';
import { CoursesService } from '../../data-access/courses.service';
import { CourseListPageComponent } from './course-list-page.component';

const es = spanishI18n();

class AccountingServiceStub {
  readonly userAccounting = {
    value: signal({
      userId: 'user-student-1',
      name: 'Ana A.',
      level: 2,
      courses: [
        {
          courseId: 'cohort-201',
          courseName: 'Legislación',
          coins: 100,
          lives: 5,
          maxLives: 5,
        },
      ],
    }),
    isLoading: signal(false),
    error: signal(undefined),
    reload: (): boolean => true,
  };
}

class AuthServiceStub {
  readonly currentUser = signal<User | null>({
    id: 'user-gestor-1',
    email: 'gestor@utn.edu.ar',
    firstName: 'Prof',
    lastName: 'Gestor',
    role: 'gestor' as unknown as 'teacher',
  });
  readonly isAuthenticated = signal(true);
}

class CoursesServiceStub {
  institutionResponse: Observable<InstitutionResponse> = of({
    id: 'institution-1',
    name: 'Universidad Tecnológica Nacional',
  });

  createResponse: Observable<CourseBaseResponse> = of({
    id: 'course-1',
    institutionId: 'institution-1',
    name: 'Programación IV',
    createdAt: '2026-09-21T00:00:00Z',
  });

  courseBasesResponse: Observable<CourseBaseResponse[]> = of([
    {
      id: 'course-1',
      institutionId: 'institution-1',
      name: 'Programación IV',
      createdAt: '2026-09-21T00:00:00Z',
    },
  ]);

  createCohortResponse: Observable<CourseCohortResponse> = of({
    id: 'cohort-created-1',
    courseBaseId: 'course-1',
    status: 'ACTIVE',
    startDate: '2026-04-01',
    endDate: '2026-07-31',
    invitationCode: 'INV-1234',
  });

  readonly mockCohortsSignal = signal<CourseCohortPageResponse | undefined>({
    content: [
      {
        id: 'cohort-101',
        courseBaseName: 'Programación IV',
        status: 'ACTIVE',
        startDate: '2026-03-01',
        endDate: '2026-07-15',
        professorRole: 'PROFESSOR',
        invitationCode: 'PROG-4-2026',
      },
      {
        id: 'cohort-102',
        courseBaseName: 'Bases de Datos',
        status: 'DRAFT',
        startDate: '2026-08-01',
        endDate: '2026-12-15',
        professorRole: 'PROFESSOR_READ_ONLY',
      },
    ],
    page: 0,
    size: 10,
    totalElements: 2,
    totalPages: 1,
  });

  readonly isLoadingSignal = signal(false);
  readonly errorSignal = signal<unknown>(undefined);

  getInstitutionByName(_name: string): Observable<InstitutionResponse> {
    return this.institutionResponse;
  }

  getCourseBasesByInstitution(_institutionId: string): Observable<CourseBaseResponse[]> {
    return this.courseBasesResponse;
  }

  createCourseBase(_payload: CreateCourseBaseRequest): Observable<CourseBaseResponse> {
    return this.createResponse;
  }

  createCourseCohort(_payload: CreateCourseCohortRequest): Observable<CourseCohortResponse> {
    return this.createCohortResponse;
  }

  getProfessors(): Observable<{ id: string; name: string; email?: string; role?: string }[]> {
    return of([
      {
        id: '2db91e4f-a408-4b4f-85ec-a68804984cad',
        name: 'Prof. Casamayor',
        email: 'casamayor@utn.edu.ar',
      },
      {
        id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
        name: 'Prof. Almada',
        email: 'almada@utn.edu.ar',
      },
    ]);
  }

  deactivateCourseCohort(_id: string): Observable<void> {
    return of(undefined);
  }

  getCohortById(id: string): Observable<CourseCohortDetail> {
    return of({
      id,
      courseBaseId: 'course-1',
      courseBaseName: 'Programación IV',
      status: 'ACTIVE',
      startDate: '2026-03-01',
      endDate: '2026-07-15',
    });
  }

  readonly staffSignal = signal<ReadonlyMap<string, CohortTeachingStaff> | undefined>(undefined);
  staffIds: () => readonly string[] = () => [];

  getCohortsTeachingStaffResource(
    cohortIds: () => readonly string[],
  ): ResourceRef<ReadonlyMap<string, CohortTeachingStaff> | undefined> {
    this.staffIds = cohortIds;
    return { value: this.staffSignal } as unknown as ResourceRef<
      ReadonlyMap<string, CohortTeachingStaff> | undefined
    >;
  }

  getMyCohortsResource(
    _statusSignal?: () => CohortStatus | 'ALL' | null | undefined,
    _pageSignal?: () => number,
    _sizeSignal?: () => number,
  ): HttpResourceRef<CourseCohortPageResponse | undefined> {
    return {
      value: this.mockCohortsSignal,
      isLoading: this.isLoadingSignal,
      error: this.errorSignal,
      status: signal(200),
      reload: (): boolean => true,
    } as unknown as HttpResourceRef<CourseCohortPageResponse | undefined>;
  }
}

describe('CourseListPageComponent', () => {
  let component: CourseListPageComponent;
  let fixture: ComponentFixture<CourseListPageComponent>;
  let compiled: HTMLElement;
  let coursesService: CoursesServiceStub;
  let authService: AuthServiceStub;
  let accountingService: AccountingServiceStub;
  let router: Router;

  const toastMessages = (): string[] =>
    TestBed.inject(ToastService)
      .toasts()
      .map(toast => toast.message);

  // The Adventure switch persists in localStorage: it must not leak into the next test.
  afterEach(() => localStorage.clear());

  beforeEach(async () => {
    coursesService = new CoursesServiceStub();
    authService = new AuthServiceStub();
    accountingService = new AccountingServiceStub();
    await TestBed.configureTestingModule({
      imports: [CourseListPageComponent],
      providers: [
        provideSpanishI18n(),
        provideRouter([]),
        { provide: CoursesService, useValue: coursesService },
        { provide: AuthService, useValue: authService },
        { provide: AccountingService, useValue: accountingService },
        { provide: ExternalGroupsService, useValue: quietGroups() },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(CourseListPageComponent);
    fixture.detectChanges();
    component = fixture.componentInstance;
    compiled = fixture.nativeElement as HTMLElement;
  });

  describe('Modal & Course Base Creation (Existing functionality)', () => {
    it('loads the fixed institution before opening the modal', () => {
      component.openCreateModal();

      expect(component.institutionId()).toBe('institution-1');
      expect(component.isCreateModalOpen()).toBe(true);
      expect(component.isLoadingInstitution()).toBe(false);
    });

    it('shows the backend error when institution lookup fails', () => {
      coursesService.institutionResponse = throwError(
        () => new HttpErrorResponse({ error: { message: 'No autorizada' }, status: 401 }),
      );

      component.openCreateModal();

      expect(toastMessages()).toEqual(['No autorizada']);
      expect(component.isCreateModalOpen()).toBe(false);
    });

    it('explains a 403 on the subject lookup instead of echoing the raw denial', () => {
      coursesService.institutionResponse = throwError(
        () => new HttpErrorResponse({ error: { message: 'Access Denied' }, status: 403 }),
      );

      component.openCreateModal();

      expect(toastMessages()).toEqual([
        'Tu rol no puede crear materias. Pedile a un gestor de tu institución que lo haga.',
      ]);
    });

    it('closes the modal and shows success after creating a Course Base', () => {
      component.institutionId.set('institution-1');
      component.isCreateModalOpen.set(true);

      component.createCourseBase({ institutionId: 'institution-1', name: 'Programación IV' });

      expect(component.createdCourseName()).toBe('Programación IV');
      expect(component.isCreateModalOpen()).toBe(false);
      expect(component.isSubmitting()).toBe(false);
    });

    it('renders "Crear materia" button when user is a gestor', () => {
      expect(component.isGestor()).toBe(true);

      const createBtn = Array.from(compiled.querySelectorAll('.page-header generic-button')).find(
        btn => btn.textContent?.includes('Crear materia'),
      );
      expect(createBtn).toBeTruthy();
    });

    it('hides "Crear materia" button and prevents openCreateModal when user is not a gestor', () => {
      authService.currentUser.set({
        id: 'user-regular',
        email: 'prof@utn.edu.ar',
        firstName: 'Prof',
        lastName: 'Regular',
        role: 'teacher',
      });
      coursesService.mockCohortsSignal.set({
        content: [
          {
            id: 'cohort-write',
            courseBaseName: 'Programación',
            status: 'ACTIVE',
            startDate: '2026-03-01',
            endDate: '2026-07-15',
            professorRole: 'PROFESSOR',
          },
        ],
        page: 0,
        size: 10,
        totalElements: 1,
        totalPages: 1,
      });
      fixture.detectChanges();

      expect(component.isGestor()).toBe(false);

      const createBtn = Array.from(compiled.querySelectorAll('.page-header generic-button')).find(
        btn => btn.textContent?.includes('Crear materia'),
      );
      expect(createBtn).toBeFalsy();

      component.openCreateModal();
      expect(component.isCreateModalOpen()).toBe(false);
    });

    it('blocks createCourseBase if user is not a gestor', () => {
      authService.currentUser.set({
        id: 'user-regular',
        email: 'prof@utn.edu.ar',
        firstName: 'Prof',
        lastName: 'Regular',
        role: 'teacher',
      });
      coursesService.mockCohortsSignal.set({
        content: [],
        page: 0,
        size: 10,
        totalElements: 0,
        totalPages: 0,
      });
      fixture.detectChanges();

      component.createCourseBase({ institutionId: 'institution-1', name: 'Unauthorized Course' });
      expect(component.isSubmitting()).toBe(false);
      expect(component.createdCourseName()).toBe('');
    });
  });

  describe('Student Mis Cursos', () => {
    let studentFixture: ComponentFixture<CourseListPageComponent>;
    let studentEl: HTMLElement;

    beforeEach(() => {
      authService.currentUser.set({
        id: 'user-student-1',
        email: 'alumno@frc.utn.edu.ar',
        firstName: 'Ana',
        lastName: 'Alumna',
        role: 'student' as unknown as 'teacher',
      });
      coursesService.mockCohortsSignal.set({
        content: [
          {
            id: 'cohort-201',
            courseBaseName: 'Legislación',
            status: 'ACTIVE',
            startDate: '2026-03-01',
            endDate: '2026-07-15',
          },
          {
            id: 'cohort-202',
            courseBaseName: 'Curso Viejo',
            status: 'ARCHIVED',
            startDate: '2025-03-01',
            endDate: '2025-07-15',
          },
        ] as CourseCohortItem[],
        page: 0,
        size: 100,
        totalElements: 2,
        totalPages: 1,
      });
      studentFixture = TestBed.createComponent(CourseListPageComponent);
      studentFixture.detectChanges();
      studentEl = studentFixture.nativeElement as HTMLElement;
    });

    const setStudentCohortSettings = (settings: Record<string, unknown>): void => {
      coursesService.mockCohortsSignal.set({
        content: [
          {
            id: 'cohort-201',
            courseBaseName: 'Legislación',
            status: 'ACTIVE',
            startDate: '2026-03-01',
            endDate: '2026-07-15',
            settings,
          },
        ] as CourseCohortItem[],
        page: 0,
        size: 100,
        totalElements: 1,
        totalPages: 1,
      });
      studentFixture.detectChanges();
    };

    // The simplified card only shows the name: the staff is checked on the data it gets.
    const professorNames = (): string[] =>
      studentFixture.componentInstance
        .studentCourses()
        .flatMap(course => (course.professors ?? []).map(prof => prof.name));

    it('renders the student courses mapped from the user cohorts', () => {
      expect(studentEl.querySelector('app-student-courses')).not.toBeNull();
      expect(studentEl.querySelectorAll('app-student-course-card').length).toBe(1);
      expect(studentEl.textContent).toContain('Legislación');
      expect(studentEl.textContent).not.toContain('Fabio');
    });

    it('asks the teaching staff of every student cohort', () => {
      expect(coursesService.staffIds()).toEqual(['cohort-201', 'cohort-202']);
    });

    it('lists a professor assigned after the cohort was created', () => {
      coursesService.staffSignal.set(
        new Map([
          [
            'cohort-201',
            {
              active: [{ id: 'prof-9', name: 'Prof. Nueva', role: 'PROFESSOR' }],
              withdrawn: [],
            },
          ],
        ]),
      );
      studentFixture.detectChanges();

      expect(professorNames()).toContain('Prof. Nueva');
    });

    it('keeps the professors saved on creation while the staff is not loaded', () => {
      setStudentCohortSettings({ professors: [{ id: 'prof-1', name: 'Prof. Original' }] });

      expect(professorNames()).toContain('Prof. Original');
    });

    it('drops a saved professor the staff reports as withdrawn', () => {
      setStudentCohortSettings({ professors: [{ id: 'prof-1', name: 'Prof. Original' }] });
      coursesService.staffSignal.set(
        new Map([
          ['cohort-201', { active: [], withdrawn: [{ id: 'prof-1', name: 'Prof. Original' }] }],
        ]),
      );
      studentFixture.detectChanges();

      expect(professorNames()).not.toContain('Prof. Original');
    });

    it('loads every cohort in one page with the ALL filter', () => {
      const facade = studentFixture.componentInstance.facade;

      expect(facade.selectedTab()).toBe('ALL');
      expect(facade.pageSize()).toBe(100);
    });

    it('opens the course cohort detail with the cohort id', () => {
      let navigated: unknown[] = [];
      router.navigate = (commands: readonly unknown[]): Promise<boolean> => {
        navigated = [...commands];
        return Promise.resolve(true);
      };

      studentEl.querySelector<HTMLElement>('app-student-course-card .course-name')!.click();

      expect(navigated).toEqual(['/courses', 'cohort-201']);
    });

    it('opens Adventure Mode with the cohort id from the student card', () => {
      let navigated: unknown[] = [];
      router.navigate = (commands: readonly unknown[]): Promise<boolean> => {
        navigated = [...commands];
        return Promise.resolve(true);
      };

      // The whole card opens Adventure Mode once the student turns the switch on
      studentEl.querySelector<HTMLInputElement>('generic-switch input')!.click();
      studentFixture.detectChanges();
      studentEl.querySelector<HTMLElement>('app-student-course-card a.course-link')!.click();

      expect(navigated).toEqual(['/roadmap/play', 'cohort-201']);
    });

    it('shows the skeleton while the cohorts load', () => {
      coursesService.isLoadingSignal.set(true);
      studentFixture.detectChanges();

      expect(studentEl.querySelector('generic-skeleton')).not.toBeNull();
      expect(studentEl.querySelector('app-student-courses')).toBeNull();
    });

    it('shows the error callout instead of an empty list', () => {
      coursesService.errorSignal.set(new HttpErrorResponse({ status: 500 }));
      studentFixture.detectChanges();

      expect(studentEl.querySelector('generic-callout')).not.toBeNull();
      expect(studentEl.querySelector('app-student-courses')).toBeNull();
    });
  });

  describe('Home Mis Cursos — Tabs & Cohorts Grid (US-14 / T03)', () => {
    it('renders the page title "Mis Cursos" and filter tabs', () => {
      expect(compiled.querySelector('h1')?.textContent).toContain('Mis Cursos');

      const tabs = compiled.querySelector('generic-tabs');
      expect(tabs).toBeTruthy();
    });

    it('renders cohort cards inside the grid', () => {
      const cards = compiled.querySelectorAll('app-cohort-card');
      expect(cards.length).toBe(2);

      const firstCardName = cards[0].querySelector('.course-name')?.textContent;
      expect(firstCardName).toContain('Programación IV');
    });

    it('updates selectedTab and resets page to 0 when onTabChange is called', () => {
      component.page.set(2);
      component.onTabChange('DRAFT');

      expect(component.selectedTab()).toBe('DRAFT');
      expect(component.page()).toBe(0);
    });

    it('renders the toolbar with search field, sort dropdown, and view toggle', () => {
      expect(compiled.querySelector('.toolbar')).toBeTruthy();
      expect(compiled.querySelector('generic-search-field')).toBeTruthy();
      expect(compiled.querySelector('generic-select')).toBeTruthy();
      expect(compiled.querySelector('generic-view-toggle')).toBeTruthy();
    });

    it('names the sort select for screen readers without duplicating it on the container', () => {
      const sortContainer = compiled.querySelector('.toolbar-sort');
      const sortSelect = compiled.querySelector('.toolbar-sort select');

      expect(sortContainer?.getAttribute('role')).toBeNull();
      expect(sortContainer?.getAttribute('aria-label')).toBeNull();
      expect(sortSelect?.getAttribute('aria-label')).toBe('Ordenar cursos');
    });

    it('filters visible cohorts when searching', () => {
      expect(component.visibleCohorts().length).toBe(2);

      component.search.set('Bases');
      fixture.detectChanges();

      expect(component.visibleCohorts().length).toBe(1);
      expect(component.visibleCohorts()[0].courseBaseName).toBe('Bases de Datos');
    });

    it('sorts visible cohorts alphabetically by name', () => {
      component.onSortChange('name');
      fixture.detectChanges();

      const sortedNames = component.visibleCohorts().map(c => c.courseBaseName);
      expect(sortedNames).toEqual(['Bases de Datos', 'Programación IV']);
    });

    it('toggles between cards grid and rows list view', () => {
      expect(compiled.querySelector('.cohorts-grid')).toBeTruthy();
      expect(compiled.querySelector('.cohorts-rows')).toBeFalsy();

      component.view.set('list');
      fixture.detectChanges();

      expect(compiled.querySelector('.cohorts-grid')).toBeFalsy();
      expect(compiled.querySelector('.cohorts-rows')).toBeTruthy();
    });

    it('shows the loading skeleton and announces it in a persistent status region (CA1)', () => {
      coursesService.isLoadingSignal.set(true);
      fixture.detectChanges();

      const loading = compiled.querySelector('.loading-skeleton');
      expect(loading?.querySelector('[aria-busy]')).toBeNull();
      expect(loading?.querySelector('generic-skeleton')).toBeTruthy();
      const status = compiled.querySelector('[role="status"].tpi-sr-only');
      expect(status?.textContent).toContain('Cargando');
      expect(compiled.querySelector('.cohorts-grid')).toBeFalsy();

      coursesService.isLoadingSignal.set(false);
      fixture.detectChanges();

      expect(compiled.querySelector('[role="status"].tpi-sr-only')).toBe(status);
      expect(status?.textContent?.trim()).toBe('');
      expect(compiled.querySelector('.loading-skeleton')).toBeNull();
    });

    it('shows error callout when cohort query fails and allows retry', () => {
      coursesService.errorSignal.set(new Error('Network error'));
      fixture.detectChanges();

      const errorCallout = compiled.querySelector('generic-callout[tone="danger"]');
      expect(errorCallout).toBeTruthy();
      expect(errorCallout?.textContent).toContain('Error al cargar los cursos');

      let reloadCalled = false;
      component.facade.reload = (): void => {
        reloadCalled = true;
      };
      component.reloadCohorts();
      expect(reloadCalled).toBe(true);
    });

    it('shows friendly empty state when cohorts list is empty (CA2)', () => {
      coursesService.mockCohortsSignal.set({
        content: [],
        page: 0,
        size: 10,
        totalElements: 0,
        totalPages: 0,
      });
      fixture.detectChanges();

      const emptyState = compiled.querySelector('generic-empty-state');
      expect(emptyState).toBeTruthy();
      expect(es.t(component.emptyStateDescription())).toContain('No tenés cursos activos');
    });

    it('navigates to course detail on onViewCohort and onManageCohort', () => {
      let navigatedUrl: unknown[] = [];
      router.navigate = (commands: readonly unknown[]): Promise<boolean> => {
        navigatedUrl = [...commands];
        return Promise.resolve(true);
      };

      const mockCohort: CourseCohortItem = {
        id: 'cohort-101',
        courseBaseName: 'Programación IV',
        status: 'ACTIVE',
        startDate: '2026-03-01',
        endDate: '2026-07-15',
        professorRole: 'PROFESSOR',
      };

      component.onViewCohort(mockCohort);
      expect(navigatedUrl).toEqual(['/courses', 'cohort-101']);

      component.onManageCohort(mockCohort);
      expect(navigatedUrl).toEqual(['/courses', 'cohort-101']);
    });

    it('navigates to Adventure Mode on onOpenRoadmap', () => {
      let navigatedUrl: unknown[] = [];
      router.navigate = (commands: readonly unknown[]): Promise<boolean> => {
        navigatedUrl = [...commands];
        return Promise.resolve(true);
      };

      const mockCohort: CourseCohortItem = {
        id: 'cohort-101',
        courseBaseName: 'Programación IV',
        status: 'ACTIVE',
        startDate: '2026-03-01',
        endDate: '2026-07-15',
        professorRole: 'PROFESSOR',
      };

      component.onOpenRoadmap(mockCohort);
      expect(navigatedUrl).toEqual(['/roadmap/play', 'cohort-101']);
    });

    it('moves to the requested page and keeps the index within bounds', () => {
      coursesService.mockCohortsSignal.set({
        content: [],
        page: 0,
        size: 10,
        totalElements: 25,
        totalPages: 3,
      });
      fixture.detectChanges();

      expect(component.page()).toBe(0);
      component.goToPage(1);
      expect(component.page()).toBe(1);

      component.goToPage(2);
      expect(component.page()).toBe(2);

      // Should not exceed totalPages - 1
      component.goToPage(3);
      expect(component.page()).toBe(2);

      component.goToPage(0);
      expect(component.page()).toBe(0);

      // Should not go below 0
      component.goToPage(-1);
      expect(component.page()).toBe(0);
    });
  });

  describe('Cohort Creation Modal & Actions', () => {
    it('fetches institution and active course bases when opening cohort modal', () => {
      component.openCreateCohortModal();

      expect(component.institutionId()).toBe('institution-1');
      expect(component.availableCourseBases().length).toBe(1);
      expect(component.availableCourseBases()[0].name).toBe('Programación IV');
      expect(component.isCreateCohortModalOpen()).toBe(true);
      expect(component.isLoadingCohortData()).toBe(false);
    });

    it('shows error when fetching course bases fails', () => {
      coursesService.courseBasesResponse = throwError(
        () =>
          new HttpErrorResponse({
            error: { message: 'Error al obtener cursos bases' },
            status: 500,
          }),
      );

      component.openCreateCohortModal();

      expect(toastMessages()).toEqual(['Error al obtener cursos bases']);
      expect(component.isCreateCohortModalOpen()).toBe(false);
    });

    it('tells a professor without permission why the course cannot be created', () => {
      coursesService.courseBasesResponse = throwError(
        () => new HttpErrorResponse({ error: { message: 'Access Denied' }, status: 403 }),
      );

      component.openCreateCohortModal();

      expect(toastMessages()).toEqual([
        'Tu rol no puede crear cursos. Pedile a un gestor de tu institución que lo haga.',
      ]);
      expect(compiled.textContent).not.toContain('Access Denied');
      expect(component.isCreateCohortModalOpen()).toBe(false);
    });

    it('creates cohort, updates createdCohort signal, closes modal and reloads list', () => {
      component.isCreateCohortModalOpen.set(true);
      let reloadCalled = false;
      component.facade.reload = (): void => {
        reloadCalled = true;
      };

      component.createCourseCohort({
        courseBaseId: 'course-1',
        startDate: '2027-04-01',
        endDate: '2027-07-31',
      });

      expect(component.createdCohort()?.id).toBe('cohort-created-1');
      expect(component.createdCohort()?.invitationCode).toBe('INV-1234');
      expect(component.isCreateCohortModalOpen()).toBe(false);
      expect(component.isSubmittingCohort()).toBe(false);
      expect(reloadCalled).toBe(true);
    });

    it('handles error when creating cohort fails', () => {
      coursesService.createCohortResponse = throwError(
        () =>
          new HttpErrorResponse({
            error: { message: 'La fecha de fin debe ser posterior' },
            status: 400,
          }),
      );

      component.createCourseCohort({
        courseBaseId: 'course-1',
        startDate: '2027-08-01',
        endDate: '2027-04-01',
      });

      expect(component.cohortRequestError()).toBe('La fecha de fin debe ser posterior');
      expect(component.isSubmittingCohort()).toBe(false);
    });

    it('sends a taken cohort name to the modal name field instead of the callout', () => {
      coursesService.createCohortResponse = throwError(() =>
        nameConflict('course-cohort-name-taken'),
      );

      component.createCourseCohort({
        courseBaseId: 'course-1',
        startDate: '2027-04-01',
        endDate: '2027-08-01',
      });

      expect(component.cohortNameConflict()).toBe(true);
      expect(component.cohortRequestError()).toBe('');
    });

    it('deactivates a draft cohort and displays success message on onDeleteCohort', () => {
      const mockDraft: CourseCohortItem = {
        id: 'cohort-102',
        courseBaseName: 'Bases de Datos',
        status: 'DRAFT',
        startDate: '2026-08-01',
        endDate: '2026-12-15',
        professorRole: 'PROFESSOR',
      };

      let reloadCalled = false;
      component.facade.reload = (): void => {
        reloadCalled = true;
      };

      component.onDeleteCohort(mockDraft);

      expect(component.deletedCohortMessage()).toContain('Bases de Datos');
      expect(reloadCalled).toBe(true);
    });
  });

  describe('Template event wiring & edge paths', () => {
    let navigatedUrl: unknown[];

    beforeEach(() => {
      navigatedUrl = [];
      router.navigate = (commands: readonly unknown[]): Promise<boolean> => {
        navigatedUrl = [...commands];
        return Promise.resolve(true);
      };
    });

    function clickButtonByText(text: string): void {
      const button = fixture.debugElement
        .queryAll(By.css('generic-button'))
        .find(btn => (btn.nativeElement as HTMLElement).textContent?.includes(text));
      expect(button ?? null).not.toBeNull();
      if (!button) return;
      button.triggerEventHandler('click', undefined);
      fixture.detectChanges();
    }

    it('opens the create modal through the template button click', () => {
      component.institutionId.set('institution-1');

      clickButtonByText('Crear materia');

      expect(component.isCreateModalOpen()).toBe(true);
    });

    it('switches the tab through the tabs component event', () => {
      fixture.debugElement
        .query(By.css('generic-tabs'))
        .triggerEventHandler('activeIdChange', 'DRAFT');
      expect(component.selectedTab()).toBe('DRAFT');
      expect(component.page()).toBe(0);
    });

    it('retries loading through the retry button click', () => {
      coursesService.errorSignal.set(new Error('Network error'));
      fixture.detectChanges();

      let reloadCalled = false;
      component.facade.reload = (): void => {
        reloadCalled = true;
      };
      clickButtonByText('Reintentar');
      expect(reloadCalled).toBe(true);
    });

    it('navigates when cohort card view and manage events fire', () => {
      const card = fixture.debugElement.query(By.css('app-cohort-card'));
      const mockCohort: CourseCohortItem = {
        id: 'cohort-101',
        courseBaseName: 'Programación IV',
        status: 'ACTIVE',
        startDate: '2026-03-01',
        endDate: '2026-07-15',
        professorRole: 'PROFESSOR',
      };

      card.triggerEventHandler('viewCohort', mockCohort);
      expect(navigatedUrl).toEqual(['/courses', 'cohort-101']);

      card.triggerEventHandler('manageCohort', mockCohort);
      expect(navigatedUrl).toEqual(['/courses', 'cohort-101']);
    });

    it('paginates through the shared pagination previous and next buttons', () => {
      coursesService.mockCohortsSignal.set({
        content: [
          {
            id: 'cohort-101',
            courseBaseName: 'Programación IV',
            status: 'ACTIVE',
            startDate: '2026-03-01',
            endDate: '2026-07-15',
            professorRole: 'PROFESSOR',
          },
        ],
        page: 0,
        size: 10,
        totalElements: 25,
        totalPages: 3,
      });
      fixture.detectChanges();

      const compiled = fixture.nativeElement as HTMLElement;
      const press = (label: string): void => {
        compiled.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!.click();
        fixture.detectChanges();
      };

      press('Página siguiente');
      expect(component.page()).toBe(1);

      press('Página anterior');
      expect(component.page()).toBe(0);
    });

    it('submits and cancels through the course base form modal events', () => {
      component.institutionId.set('institution-1');
      component.isCreateModalOpen.set(true);
      fixture.detectChanges();

      const modal = fixture.debugElement.query(By.css('app-course-base-form-modal'));
      modal.triggerEventHandler('submitted', {
        institutionId: 'institution-1',
        name: 'Programación V',
      });
      expect(component.createdCourseName()).toBe('Programación IV');
      expect(component.isCreateModalOpen()).toBe(false);

      component.isCreateModalOpen.set(true);
      fixture.detectChanges();
      modal.triggerEventHandler('cancelled', undefined);
      expect(component.isCreateModalOpen()).toBe(false);
    });

    it('surfaces the backend error when creating a course base fails', () => {
      coursesService.createResponse = throwError(
        () => new HttpErrorResponse({ error: { message: 'No se pudo crear' }, status: 500 }),
      );
      component.institutionId.set('institution-1');
      component.isCreateModalOpen.set(true);

      component.createCourseBase({ institutionId: 'institution-1', name: 'Programación' });

      expect(component.requestError()).toBe('No se pudo crear');
      expect(component.isSubmitting()).toBe(false);
    });

    it('explains in Spanish that the course base name is already taken', () => {
      coursesService.createResponse = throwError(() => nameConflict('course-base-name-taken'));
      component.institutionId.set('institution-1');
      component.isCreateModalOpen.set(true);

      component.createCourseBase({ institutionId: 'institution-1', name: 'Programación' });

      expect(component.requestError()).toBe(
        'Ya existe una materia activa con ese nombre en la institución. Elegí otro nombre.',
      );
      expect(component.isCreateModalOpen()).toBe(true);
    });

    it('explains in Spanish that the course base short name is already taken', () => {
      coursesService.createResponse = throwError(() =>
        nameConflict('course-base-short-name-taken'),
      );
      component.institutionId.set('institution-1');

      component.createCourseBase({
        institutionId: 'institution-1',
        name: 'Inglés técnico',
        shortName: 'ING-1',
      });

      expect(component.requestError()).toBe(
        'Ya existe una materia activa con esa sigla en la institución. Elegí otra sigla.',
      );
    });

    it('closes the create modal unless submitting', () => {
      component.isCreateModalOpen.set(true);
      component.closeCreateModal();
      expect(component.isCreateModalOpen()).toBe(false);

      component.isCreateModalOpen.set(true);
      component.isSubmitting.set(true);
      component.closeCreateModal();
      expect(component.isCreateModalOpen()).toBe(true);
    });
  });
});

function quietGroups(): Pick<ExternalGroupsService, 'watch'> {
  const value = signal(undefined);
  return {
    watch: () =>
      ({
        value,
        isLoading: (): boolean => false,
        error: (): undefined => undefined,
        reload: (): undefined => undefined,
      }) as unknown as ReturnType<ExternalGroupsService['watch']>,
  };
}
