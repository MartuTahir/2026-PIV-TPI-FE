import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, NavigationExtras, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ApiError } from '../../../../core/models/problem-details.model';
import { AuthService } from '../../../../core/auth/auth.service';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { AccountingService } from '../../../accounting/data-access/accounting.service';
import {
  FakeHttpResource,
  fakeHttpResource,
} from '../../../admin/slices/09-llm-providers/data-access/fake-resource.testing';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CourseCohortDetail } from '../../data-access/cohort-detail.models';
import { CohortProfessorHeaderComponent } from '../../ui/cohort-professor-header/cohort-professor-header.component';
import { CoursesService } from '../../data-access/courses.service';
import { CohortLayoutPageComponent } from './cohort-layout-page.component';

describe('CohortLayoutPageComponent', () => {
  let fixture: ComponentFixture<CohortLayoutPageComponent>;
  let facade: CohortContextFacade;
  let router: Router;

  const mockCohort: CourseCohortDetail = {
    id: 'cohort-300',
    courseBaseId: 'base-1',
    courseBaseName: 'Base de Datos I',
    status: 'ACTIVE',
    startDate: '2026-03-01',
    endDate: '2026-07-15',
    invitationCode: 'BD-2026',
    professorRole: 'PROFESSOR',
  };

  const authStub = {
    currentUser: signal({
      id: 'prof-1',
      email: 'prof@utn.edu.ar',
      firstName: 'Profesor',
      lastName: 'Prueba',
      role: 'teacher',
    }),
  };

  let accountingStub: {
    userAccounting: FakeHttpResource<{
      userId: string;
      courses: { courseId: string; lives: number; maxLives: number; coins: number }[];
    }>;
  };

  const can = vi.fn((_capability: string): boolean => true);

  beforeEach(async () => {
    can.mockReset();
    can.mockReturnValue(true);
    accountingStub = { userAccounting: fakeHttpResource({ userId: 'prof-1', courses: [] }) };
    await TestBed.configureTestingModule({
      imports: [CohortLayoutPageComponent],
      providers: [
        provideSpanishI18n(),
        CohortContextFacade,
        provideRouter([]),
        { provide: AuthService, useValue: authStub },
        { provide: AccountingService, useValue: accountingStub },
        { provide: PermissionsService, useValue: { can } },
      ],
    }).compileComponents();

    facade = TestBed.inject(CohortContextFacade);
    router = TestBed.inject(Router);

    fixture = TestBed.createComponent(CohortLayoutPageComponent);
  });

  it('hides from the nav the tabs whose permission the pack lacks', () => {
    can.mockImplementation(capability => capability === 'readCourseAttendance');

    expect(fixture.componentInstance.hiddenTabs()).toEqual(['general', 'parameters']);
    expect(can).toHaveBeenCalledWith('readCourseContent');
    expect(can).toHaveBeenCalledWith('configureCohortParameters');
  });

  it('renders the page loading state when loading and no cohort is present', () => {
    facade.isLoading.set(true);
    facade.cohort.set(null);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('generic-page-loading')).toBeTruthy();
    expect(
      compiled.querySelector('generic-page-loading [role="heading"][aria-level="1"]'),
    ).toBeTruthy();
  });

  it('keeps the page loading live region mounted after the load ends', () => {
    facade.isLoading.set(true);
    facade.cohort.set(null);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    const pageLoading = compiled.querySelector('generic-page-loading');

    facade.isLoading.set(false);
    facade.error.set('No se pudo conectar con el servidor');
    fixture.detectChanges();

    expect(compiled.querySelector('generic-page-loading')).toBe(pageLoading);
    expect(pageLoading?.querySelector('[role="status"]')).toBeTruthy();
    expect(pageLoading?.querySelector('[role="heading"]')).toBeNull();
  });

  it('renders error callout when error occurs', () => {
    facade.isLoading.set(false);
    facade.cohort.set(null);
    facade.error.set('No se pudo conectar con el servidor');
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('generic-callout')).toBeTruthy();
    expect(compiled.textContent).toContain('No se pudo conectar con el servidor');
  });

  it('renders header, navigation and main outlet when cohort is loaded', () => {
    facade.isLoading.set(false);
    facade.error.set(null);
    facade.setCohort(mockCohort);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('app-cohort-professor-header')).toBeTruthy();
    expect(compiled.querySelector('app-cohort-professor-nav')).toBeTruthy();
    expect(compiled.querySelector('router-outlet')).toBeTruthy();
    expect(compiled.textContent).toContain('Base de Datos I');
  });

  it('passes the course name down to the navigation bar only when sticky', () => {
    facade.isLoading.set(false);
    facade.error.set(null);
    facade.setCohort(mockCohort);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('app-cohort-professor-nav .nav-course-name')).toBeNull();

    fixture.componentInstance.isNavSticky.set(true);
    fixture.detectChanges();

    const navName = compiled.querySelector('app-cohort-professor-nav .nav-course-name');
    expect(navName?.textContent?.trim()).toBe('Base de Datos I');
  });

  it('explains in text that the access is read-only when the membership cannot write', () => {
    facade.setCohort(mockCohort);
    facade.setMembership({
      courseCohortId: mockCohort.id,
      role: 'PROFESSOR_READ_ONLY',
      canRead: true,
      canWrite: false,
    });
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Acceso de solo lectura');
    expect(compiled.textContent).toContain('no modificarla');
  });

  it('explains that an archived cohort can no longer be changed (CA6)', () => {
    facade.setCohort({ ...mockCohort, status: 'ARCHIVED' });
    facade.setMembership({
      courseCohortId: mockCohort.id,
      role: 'PROFESSOR',
      canRead: true,
      canWrite: true,
    });
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Curso archivado');
    expect(compiled.textContent).toContain('ya no se puede');
    expect(compiled.textContent).not.toContain('Acceso de solo lectura');
  });

  it('does not show the read-only notice when the membership can write', () => {
    facade.setCohort(mockCohort);
    facade.setMembership({
      courseCohortId: mockCohort.id,
      role: 'PROFESSOR',
      canRead: true,
      canWrite: true,
    });
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).not.toContain('Acceso de solo lectura');
  });

  it('navigates back to /courses when goBack is called', () => {
    let lastNavigated: unknown[] = [];
    router.navigate = (commands: readonly unknown[]): Promise<boolean> => {
      lastNavigated = [...commands];
      return Promise.resolve(true);
    };

    const component = fixture.componentInstance;
    component.goBack();

    expect(lastNavigated).toEqual(['/courses']);
  });

  it('opens the question bank of the course from the "Administrar curso" menu of the header', () => {
    let lastNavigated: unknown[] = [];
    router.navigate = (commands: readonly unknown[]): Promise<boolean> => {
      lastNavigated = [...commands];
      return Promise.resolve(true);
    };
    facade.isLoading.set(false);
    facade.error.set(null);
    facade.setCohort(mockCohort);
    fixture.detectChanges();

    const header = fixture.debugElement.query(By.directive(CohortProfessorHeaderComponent))
      .componentInstance as CohortProfessorHeaderComponent;
    header.openQuestionBank.emit();

    expect(lastNavigated).toEqual(['/courses', 'cohort-300', 'question-bank']);
  });

  it('opens Adventure Mode (the 3D roadmap) of the cohort without going back to the list', () => {
    let lastNavigated: unknown[] = [];
    router.navigate = (commands: readonly unknown[]): Promise<boolean> => {
      lastNavigated = [...commands];
      return Promise.resolve(true);
    };

    fixture.componentInstance.openRoadmap('cohort-1');
    expect(lastNavigated).toEqual(['/roadmap/play', 'cohort-1']);

    lastNavigated = [];
    fixture.componentInstance.openRoadmap('');
    expect(lastNavigated).toEqual([]);
  });

  it('opens Adventure Mode carrying ?roadmap when present in the current URL (D-2)', () => {
    let lastNavigated: unknown[] = [];
    let lastExtras: NavigationExtras | undefined;
    vi.spyOn(router, 'url', 'get').mockReturnValue('/courses/cohort-1/general?roadmap=r-practice');
    router.navigate = (
      commands: readonly unknown[],
      extras?: NavigationExtras,
    ): Promise<boolean> => {
      lastNavigated = [...commands];
      lastExtras = extras;
      return Promise.resolve(true);
    };

    fixture.componentInstance.openRoadmap('cohort-1');
    expect(lastNavigated).toEqual(['/roadmap/play', 'cohort-1']);
    expect(lastExtras?.queryParams).toEqual({ roadmap: 'r-practice' });
  });

  it('keeps the student header without stats when the course balances fail to load', () => {
    accountingStub.userAccounting.error.set(new Error('GET /enrollments/me failed'));
    facade.setCohort(mockCohort);
    facade.setMembership({
      courseCohortId: mockCohort.id,
      role: 'STUDENT',
      canRead: true,
      canWrite: false,
    });
    fixture.detectChanges();

    expect(fixture.componentInstance.studentStats()).toBeNull();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('app-cohort-professor-header')).toBeTruthy();
  });

  it('opens the assignment drawer and says the assigned professors did not load', () => {
    const coursesService = TestBed.inject(CoursesService);
    const roster = fakeHttpResource(undefined);
    roster.error.set(new Error('GET /professors failed'));
    vi.spyOn(coursesService, 'listCourseCohortProfessors').mockReturnValue(
      roster as unknown as ReturnType<CoursesService['listCourseCohortProfessors']>,
    );
    vi.spyOn(coursesService, 'getProfessors').mockReturnValue(of([]));
    fixture = TestBed.createComponent(CohortLayoutPageComponent);
    facade.setCohort({ ...mockCohort, professorRole: 'GESTOR' });
    fixture.detectChanges();

    fixture.componentInstance.openAssignModal();
    fixture.detectChanges();

    expect(fixture.componentInstance.assignedIds()).toEqual([]);
    expect(roster.reload).toHaveBeenCalled();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('app-professor-assignment-modal')?.textContent).toContain(
      'No se pudo cargar quiénes ya son profesores del curso',
    );
  });

  it('tells students from teachers among the candidates, whatever the case of the role', () => {
    const coursesService = TestBed.inject(CoursesService);
    vi.spyOn(coursesService, 'getProfessors').mockReturnValue(
      of([
        { id: 'u1', name: 'Ana', role: 'STUDENT' },
        { id: 'u2', name: 'Beto', role: 'PROFESSOR' },
      ]),
    );
    facade.setCohort({ ...mockCohort, professorRole: 'GESTOR' });
    fixture.detectChanges();

    fixture.componentInstance.openAssignModal();

    expect(fixture.componentInstance.candidates().map(candidate => candidate.role)).toEqual([
      'student',
      'teacher',
    ]);
  });

  describe('assignProfessor', () => {
    let coursesService: CoursesService;

    beforeEach(() => {
      coursesService = TestBed.inject(CoursesService);
      facade.setCohort({ ...mockCohort, professorRole: 'GESTOR' });
      fixture.detectChanges();
    });

    it('assigns multiple professors successfully, reloads roster, and closes modal', () => {
      const inviteSpy = vi.spyOn(coursesService, 'inviteProfessor').mockReturnValue(
        of({
          id: 'assign-1',
          courseCohortId: mockCohort.id,
          professorId: 'prof-1',
          rol: 'PROFESSOR',
          activo: true,
          createdAt: '2026-10-15T00:00:00Z',
        }),
      );
      const reloadSpy = vi.spyOn(fixture.componentInstance.rosterResource, 'reload');

      fixture.componentInstance.openAssignModal();
      fixture.componentInstance.assignProfessor({
        professorIds: ['prof-1', 'prof-2'],
        rol: 'PROFESSOR',
      });

      expect(inviteSpy).toHaveBeenCalledTimes(2);
      expect(reloadSpy).toHaveBeenCalled();
      expect(fixture.componentInstance.isAssignModalOpen()).toBe(false);
      expect(fixture.componentInstance.selectedCandidateIds()).toEqual([]);
      expect(fixture.componentInstance.assignmentError()).toBe('');
    });

    it('handles partial failures safely: reloads roster for successful ones, keeps failed selected for retry and details error', () => {
      vi.spyOn(coursesService, 'inviteProfessor').mockImplementation((_cohortId, req) => {
        if (req.professorId === 'prof-1') {
          return of({
            id: 'assign-1',
            courseCohortId: mockCohort.id,
            professorId: 'prof-1',
            rol: 'PROFESSOR',
            activo: true,
            createdAt: '2026-10-15T00:00:00Z',
          });
        }
        return throwError(
          () =>
            new HttpErrorResponse({
              status: 409,
              error: { code: 'CONFLICT' },
            }),
        );
      });

      const reloadSpy = vi.spyOn(fixture.componentInstance.rosterResource, 'reload');

      fixture.componentInstance.candidates.set([
        { id: 'prof-1', fullName: 'Profesor Uno', role: 'teacher' },
        { id: 'prof-2', fullName: 'Profesor Dos', role: 'teacher' },
      ]);
      fixture.componentInstance.openAssignModal();

      fixture.componentInstance.assignProfessor({
        professorIds: ['prof-1', 'prof-2'],
        rol: 'PROFESSOR',
      });

      // Partial success must still reload roster to update assignedIds
      expect(reloadSpy).toHaveBeenCalled();
      // Modal remains open so user can see and retry
      expect(fixture.componentInstance.isAssignModalOpen()).toBe(true);
      // Only the failed ID remains selected for retry
      expect(fixture.componentInstance.selectedCandidateIds()).toEqual(['prof-2']);
      // Detailed error message is displayed
      expect(fixture.componentInstance.assignmentError()).toContain('fallaron 1');
      expect(fixture.componentInstance.assignmentError()).toContain('Profesor Dos');
    });

    it('explains a refused assignment that arrives as an ApiError, as the interceptor sends it', () => {
      vi.spyOn(coursesService, 'inviteProfessor').mockReturnValue(
        throwError(
          () =>
            new ApiError(
              {
                type: 'about:blank',
                title: 'Conflict',
                status: 409,
                detail: 'Any wording the backend chooses',
                instance: '/api/course/course-cohorts/cohort-300/professors',
                requestId: 'request-1',
              },
              null,
            ),
        ),
      );

      fixture.componentInstance.openAssignModal();
      fixture.componentInstance.assignProfessor({ professorIds: ['prof-1'], rol: 'PROFESSOR' });

      expect(fixture.componentInstance.assignmentError()).toBe(
        'El usuario ya está asignado como profesor de este curso.',
      );
    });

    it('handles complete failure without roster reload and displays specific error', () => {
      vi.spyOn(coursesService, 'inviteProfessor').mockReturnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 403,
              error: { code: 'FORBIDDEN' },
            }),
        ),
      );

      fixture.componentInstance.openAssignModal();
      // Opening may retry a roster that failed to load; only the assignment result counts here.
      const reloadSpy = vi.spyOn(fixture.componentInstance.rosterResource, 'reload');
      fixture.componentInstance.assignProfessor({
        professorIds: ['prof-1'],
        rol: 'PROFESSOR',
      });

      expect(reloadSpy).not.toHaveBeenCalled();
      expect(fixture.componentInstance.isAssignModalOpen()).toBe(true);
      expect(fixture.componentInstance.selectedCandidateIds()).toEqual(['prof-1']);
      expect(fixture.componentInstance.assignmentError()).toContain('No tenés permisos');
    });
  });
});
