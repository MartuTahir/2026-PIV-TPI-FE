import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { AuthService } from '../../../../core/auth/auth.service';
import { AccountingService } from '../../../accounting/data-access/accounting.service';
import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CourseCohortDetail } from '../../data-access/cohort-detail.models';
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

  const accountingStub = {
    userAccounting: {
      value: signal({ userId: 'prof-1', courses: [] }),
    },
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CohortLayoutPageComponent],
      providers: [
        provideSpanishI18n(),
        CohortContextFacade,
        provideRouter([]),
        { provide: AuthService, useValue: authStub },
        { provide: AccountingService, useValue: accountingStub },
      ],
    }).compileComponents();

    facade = TestBed.inject(CohortContextFacade);
    router = TestBed.inject(Router);

    fixture = TestBed.createComponent(CohortLayoutPageComponent);
  });

  it('renders loading spinner when loading and no cohort is present', () => {
    facade.isLoading.set(true);
    facade.cohort.set(null);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('generic-spinner')).toBeTruthy();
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
    expect(compiled.textContent).toContain('Cohorte archivada');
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

  describe('custom invitation code modal', () => {
    function compiled(): HTMLElement {
      return fixture.nativeElement as HTMLElement;
    }

    function openWithWriteAccess(): void {
      facade.setCohort(mockCohort);
      facade.setMembership({
        courseCohortId: mockCohort.id,
        role: 'PROFESSOR',
        canRead: true,
        canWrite: true,
      });
      fixture.detectChanges();
      compiled()
        .querySelector<HTMLButtonElement>(
          '[aria-label="Personalizar código de invitación"] button',
        )!
        .click();
      fixture.detectChanges();
    }

    it('opens the modal prefilled with the current code from the header', () => {
      openWithWriteAccess();

      expect(compiled().querySelector('app-invitation-code-modal')).toBeTruthy();
      expect(
        compiled().querySelector<HTMLInputElement>('app-invitation-code-modal input')?.value,
      ).toBe('BD-2026');
    });

    it('closes the modal once the code is saved', () => {
      const save = vi
        .spyOn(facade, 'setInvitationCode')
        .mockImplementation((_code: string, onSaved?: () => void) => onSaved?.());
      openWithWriteAccess();

      fixture.componentInstance.saveInvitationCode('NUEVO-01');
      fixture.detectChanges();

      expect(save).toHaveBeenCalledTimes(1);
      expect(save.mock.calls[0][0]).toBe('NUEVO-01');
      expect(compiled().querySelector('app-invitation-code-modal')).toBeNull();
    });

    it('keeps the modal open and shows the error when saving fails', () => {
      vi.spyOn(facade, 'setInvitationCode').mockImplementation(() =>
        facade.saveCodeError.set('The invitation code is already in use by another Course Cohort'),
      );
      openWithWriteAccess();

      fixture.componentInstance.saveInvitationCode('OCUPADO');
      fixture.detectChanges();

      expect(compiled().querySelector('app-invitation-code-modal')).toBeTruthy();
      expect(compiled().textContent).toContain('already in use');
    });

    it('clears a stale error when the modal is opened again', () => {
      facade.saveCodeError.set('error viejo');

      openWithWriteAccess();

      expect(facade.saveCodeError()).toBe('');
    });

    it('closes the modal when the route moves to another cohort', () => {
      vi.spyOn(facade, 'loadCohort').mockImplementation(() => undefined);
      openWithWriteAccess();

      fixture.componentRef.setInput('cohortId', 'cohort-400');
      fixture.detectChanges();

      expect(compiled().querySelector('app-invitation-code-modal')).toBeNull();
    });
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

      const reloadSpy = vi.spyOn(fixture.componentInstance.rosterResource, 'reload');

      fixture.componentInstance.openAssignModal();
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
