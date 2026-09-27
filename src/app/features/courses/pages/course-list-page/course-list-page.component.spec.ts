import { HttpErrorResponse, HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { AuthService } from '../../../../core/auth/auth.service';
import { User } from '../../../auth/data-access/auth.models';
import {
  CourseBaseResponse,
  CreateCourseBaseRequest,
  InstitutionResponse,
} from '../../data-access/course-base.models';
import {
  CohortStatus,
  CourseCohortItem,
  CourseCohortPageResponse,
} from '../../data-access/course-cohort.models';
import { CoursesService } from '../../data-access/courses.service';
import { CourseListPageComponent } from './course-list-page.component';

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

  createCourseBase(_payload: CreateCourseBaseRequest): Observable<CourseBaseResponse> {
    return this.createResponse;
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
      reload: () => true,
    } as unknown as HttpResourceRef<CourseCohortPageResponse | undefined>;
  }
}

describe('CourseListPageComponent', () => {
  let component: CourseListPageComponent;
  let fixture: ComponentFixture<CourseListPageComponent>;
  let compiled: HTMLElement;
  let coursesService: CoursesServiceStub;
  let authService: AuthServiceStub;
  let router: Router;

  beforeEach(async () => {
    coursesService = new CoursesServiceStub();
    authService = new AuthServiceStub();
    await TestBed.configureTestingModule({
      imports: [CourseListPageComponent],
      providers: [
        provideRouter([]),
        { provide: CoursesService, useValue: coursesService },
        { provide: AuthService, useValue: authService },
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

      expect(component.institutionLookupError()).toBe('No autorizada');
      expect(component.isCreateModalOpen()).toBe(false);
    });

    it('closes the modal and shows success after creating a Course Base', () => {
      component.institutionId.set('institution-1');
      component.isCreateModalOpen.set(true);

      component.createCourseBase({ institutionId: 'institution-1', name: 'Programación IV' });

      expect(component.createdCourseName()).toBe('Programación IV');
      expect(component.isCreateModalOpen()).toBe(false);
      expect(component.isSubmitting()).toBe(false);
    });

    it('renders "Crear curso base" button when user is a gestor', () => {
      expect(component.isGestor()).toBe(true);

      const createBtn = Array.from(compiled.querySelectorAll('.page-header generic-button')).find(
        btn => btn.textContent?.includes('Crear curso base'),
      );
      expect(createBtn).toBeTruthy();
    });

    it('hides "Crear curso base" button and prevents openCreateModal when user is not a gestor', () => {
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
        btn => btn.textContent?.includes('Crear curso base'),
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

    it('shows loading spinner with aria-busy when cohorts are loading (CA1)', () => {
      coursesService.isLoadingSignal.set(true);
      fixture.detectChanges();

      const stateContainer = compiled.querySelector('.state-container');
      expect(stateContainer?.getAttribute('aria-busy')).toBe('true');
      const spinner = compiled.querySelector('generic-spinner');
      expect(spinner).toBeTruthy();
      expect(compiled.querySelector('.cohorts-grid')).toBeFalsy();
    });

    it('shows error callout when cohort query fails and allows retry', () => {
      coursesService.errorSignal.set(new Error('Network error'));
      fixture.detectChanges();

      const errorCallout = compiled.querySelector('generic-callout[tone="red"]');
      expect(errorCallout).toBeTruthy();
      expect(errorCallout?.textContent).toContain('Error al cargar las cohortes');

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
      expect(component.emptyStateDescription()).toContain('No tenés cohortes activas');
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

    it('updates page index on nextPage and prevPage', () => {
      coursesService.mockCohortsSignal.set({
        content: [],
        page: 0,
        size: 10,
        totalElements: 25,
        totalPages: 3,
      });
      fixture.detectChanges();

      expect(component.page()).toBe(0);
      component.nextPage();
      expect(component.page()).toBe(1);

      component.nextPage();
      expect(component.page()).toBe(2);

      // Should not exceed totalPages - 1
      component.nextPage();
      expect(component.page()).toBe(2);

      component.prevPage();
      expect(component.page()).toBe(1);

      component.prevPage();
      expect(component.page()).toBe(0);

      // Should not go below 0
      component.prevPage();
      expect(component.page()).toBe(0);
    });
  });
});
