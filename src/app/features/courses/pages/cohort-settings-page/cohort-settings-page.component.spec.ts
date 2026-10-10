import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortFacade } from '../../data-access/cohort.facade';
import { CourseCohortDetail } from '../../data-access/cohort-detail.models';
import { CourseCohortResponse } from '../../data-access/course-cohort.models';
import { UpdateCohortConfigurationRequest } from '../../data-access/cohort-settings.models';
import { ExternalGroupsService } from '../../../notifications/data-access/services/external-groups.service';
import { CoursesService } from '../../data-access/courses.service';
import { CohortSettingsPageComponent } from './cohort-settings-page.component';

class ExternalGroupsServiceStub {
  watch(): {
    isLoading: ReturnType<typeof signal<boolean>>;
    error: ReturnType<typeof signal<unknown>>;
    value: ReturnType<typeof signal<undefined>>;
  } {
    return {
      isLoading: signal(false),
      error: signal<unknown>(null),
      value: signal(undefined),
    };
  }

  save = vi.fn(() => of(undefined));
  createBindCode = vi.fn(() => of({ deepLink: '', expiresAt: '' }));
}

class CoursesServiceStub {
  activateCourseCohort = vi.fn<(id: string) => Observable<CourseCohortResponse>>();
  archiveCourseCohort = vi.fn<(id: string) => Observable<CourseCohortResponse>>();
  updateCohortConfiguration =
    vi.fn<
      (id: string, payload: UpdateCohortConfigurationRequest) => Observable<CourseCohortDetail>
    >();
}

describe('CohortSettingsPageComponent', () => {
  let fixture: ComponentFixture<CohortSettingsPageComponent>;
  let component: CohortSettingsPageComponent;
  let facade: CohortContextFacade;
  let service: CoursesServiceStub;
  let activationResponse: Observable<CourseCohortResponse>;
  let requestedCohortId = '';
  const cohortList = { reload: vi.fn<() => void>() };

  const cohort: CourseCohortDetail = {
    id: 'cohort-1',
    courseBaseId: 'base-1',
    courseBaseName: 'Programación IV',
    status: 'ACTIVE',
    startDate: '2026-04-01',
    endDate: '2026-07-31',
    professorRole: 'PROFESSOR',
    settings: { displayName: 'Comisión 1', maxStudents: 40 },
  };

  function withMembership(canWrite: boolean): void {
    facade.setMembership({
      courseCohortId: cohort.id,
      role: canWrite ? 'PROFESSOR' : 'PROFESSOR_READ_ONLY',
      canRead: true,
      canWrite,
    });
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  function failWith(status: number, message?: string): void {
    service.updateCohortConfiguration.mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status, error: message ? { message } : null })),
    );
    component.save({ settings: { displayName: 'Otra' } });
    fixture.detectChanges();
  }

  beforeEach(async () => {
    service = new CoursesServiceStub();
    cohortList.reload.mockClear();

    activationResponse = of({
      id: 'cohort-1',
      courseBaseId: 'base-1',
      courseBaseName: 'Programación IV',
      status: 'ACTIVE',
      invitationCode: 'PIV-2026',
      startDate: '2026-03-01',
      endDate: '2026-07-15',
    });
    service.activateCourseCohort.mockImplementation((cohortId: string) => {
      requestedCohortId = cohortId;
      return activationResponse;
    });

    await TestBed.configureTestingModule({
      imports: [CohortSettingsPageComponent],
      providers: [
        CohortContextFacade,
        { provide: CoursesService, useValue: service },
        { provide: CohortFacade, useValue: cohortList },
        { provide: ExternalGroupsService, useClass: ExternalGroupsServiceStub },
      ],
    }).compileComponents();

    facade = TestBed.inject(CohortContextFacade);
    facade.setCohort(cohort);
    withMembership(true);

    fixture = TestBed.createComponent(CohortSettingsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('shows the editable form prefilled with the cohort configuration', () => {
    expect(text()).toContain('Configuración de la cohorte');
    expect(component.readOnlyReason()).toBe('');
    expect(component.settings().displayName).toBe('Comisión 1');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('app-cohort-settings-form'),
    ).toBeTruthy();
  });

  it('places the activation card before the cohort settings form', () => {
    const renderedElements = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
      '.activation-card, app-cohort-settings-form',
    );

    expect(renderedElements[0]?.classList.contains('activation-card')).toBe(true);
    expect(renderedElements[1]?.tagName).toBe('APP-COHORT-SETTINGS-FORM');
  });

  it('saves the changes and reflects them in the cohort context', () => {
    const updated: CourseCohortDetail = {
      ...cohort,
      professorRole: undefined,
      endDate: '2026-08-15',
      settings: { displayName: 'Comisión 2', maxStudents: 40 },
    };
    service.updateCohortConfiguration.mockReturnValueOnce(of(updated));

    component.save({ endDate: '2026-08-15', settings: { displayName: 'Comisión 2' } });
    fixture.detectChanges();

    expect(service.updateCohortConfiguration).toHaveBeenCalledWith('cohort-1', {
      endDate: '2026-08-15',
      settings: { displayName: 'Comisión 2' },
    });
    expect(facade.cohort()?.settings).toEqual({ displayName: 'Comisión 2', maxStudents: 40 });
    expect(facade.cohort()?.endDate).toBe('2026-08-15');
    expect(facade.cohort()?.professorRole).toBe('PROFESSOR');
    expect(cohortList.reload).toHaveBeenCalled();
    expect(text()).toContain('Los cambios se guardaron correctamente.');
    expect(component.isSaving()).toBe(false);
  });

  it('explains that an archived cohort cannot be edited and does not save', () => {
    facade.setCohort({ ...cohort, status: 'ARCHIVED' });
    fixture.detectChanges();

    component.save({ settings: { displayName: 'Otra' } });

    expect(text()).toContain('La cohorte está archivada');
    expect(service.updateCohortConfiguration).not.toHaveBeenCalled();
  });

  it('shows the configuration read-only to a professor without write access', () => {
    withMembership(false);
    fixture.detectChanges();

    component.save({ settings: { displayName: 'Otra' } });

    expect(text()).toContain('Tenés acceso de solo lectura');
    expect(service.updateCohortConfiguration).not.toHaveBeenCalled();
  });

  it('maps each backend error to a message the user can act on', () => {
    failWith(409);
    expect(component.saveError()).toBe('La cohorte está archivada y ya no se puede modificar.');

    failWith(403);
    expect(component.saveError()).toBe('No tenés permiso para modificar esta cohorte.');

    failWith(400);
    expect(component.saveError()).toBe(
      'Revisá los datos ingresados: alguno tiene un formato inválido.',
    );

    failWith(503);
    expect(component.saveError()).toBe(
      'No se pudo guardar la configuración. Revisá que el backend esté activo.',
    );
    expect(text()).toContain('No se pudo guardar');
    expect(component.saveSuccess()).toBe(false);
    expect(cohortList.reload).not.toHaveBeenCalled();
  });

  it('explains the enrollment rules rejected by the backend', () => {
    failWith(409, 'maxStudents must not be below the 30 students already enrolled');
    expect(component.saveError()).toBe(
      'El cupo no puede ser menor que la cantidad de alumnos que ya están inscriptos o esperando aprobación.',
    );

    failWith(400, 'enrollmentDeadline must not be after endDate');
    expect(component.saveError()).toBe(
      'Revisá el período de inscripción: tiene que cerrar después de abrir y antes del fin de la cursada.',
    );
  });

  it('enables activation for a manager when the cohort is a draft', () => {
    facade.setCohort({ ...cohort, status: 'DRAFT', professorRole: 'GESTOR' });
    facade.setMembership({
      courseCohortId: cohort.id,
      role: 'GESTOR',
      canRead: true,
      canWrite: true,
    });
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const button = compiled.querySelector<HTMLElement>(
      'generic-button[aria-label="Activar cohorte"]',
    )!;

    expect(component.activationDisabled()).toBe(false);
    expect(button.textContent).toContain('Activar cohorte');
  });

  it('activates the current cohort and updates its state', () => {
    facade.setCohort({ ...cohort, status: 'DRAFT', professorRole: 'GESTOR' });
    facade.setMembership({
      courseCohortId: cohort.id,
      role: 'GESTOR',
      canRead: true,
      canWrite: true,
    });

    component.openConfirmation();
    component.activateCohort();

    expect(requestedCohortId).toBe('cohort-1');
    expect(facade.cohort()?.status).toBe('ACTIVE');
    expect(facade.cohort()?.invitationCode).toBe('PIV-2026');
    expect(component.successMessage()).toContain('quedó activa');
    expect(component.isConfirmationOpen()).toBe(false);
  });

  it('shows a friendly calibration error returned by the backend', () => {
    facade.setCohort({ ...cohort, status: 'DRAFT', professorRole: 'GESTOR' });
    facade.setMembership({
      courseCohortId: cohort.id,
      role: 'GESTOR',
      canRead: true,
      canWrite: true,
    });

    activationResponse = throwError(
      () =>
        new HttpErrorResponse({
          status: 409,
          error: { detail: 'Course Cohort calibration must be APPROVED' },
        }),
    );

    component.openConfirmation();
    component.activateCohort();

    expect(component.errorMessage()).toContain('calibración');
    expect(component.errorMessage()).toContain('aprobada');
  });

  it('shows a friendly roster error returned by the backend', () => {
    facade.setCohort({ ...cohort, status: 'DRAFT', professorRole: 'GESTOR' });
    facade.setMembership({
      courseCohortId: cohort.id,
      role: 'GESTOR',
      canRead: true,
      canWrite: true,
    });

    activationResponse = throwError(
      () =>
        new HttpErrorResponse({
          status: 409,
          error: { message: 'Course Cohort requires at least one active roster entry' },
        }),
    );

    component.openConfirmation();
    component.activateCohort();

    expect(component.errorMessage()).toContain('padrón');
    expect(component.errorMessage()).toContain('estudiante activo');
  });

  it('disables activation for users who are not managers', () => {
    facade.setCohort({ ...cohort, status: 'DRAFT', professorRole: 'PROFESSOR' });
    facade.setMembership({
      courseCohortId: cohort.id,
      role: 'PROFESSOR',
      canRead: true,
      canWrite: true,
    });
    fixture.detectChanges();

    expect(component.activationDisabled()).toBe(true);
    expect(text()).toContain('Solo el Gestor');
  });

  it('shows the archive card between the activation card and the form', () => {
    const rendered = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
      '.activation-card, app-cohort-archive-card, app-cohort-settings-form',
    );

    expect(Array.from(rendered).map(element => element.tagName.toLowerCase())).toEqual([
      'article',
      'app-cohort-archive-card',
      'app-cohort-settings-form',
    ]);
  });

  it('archives the cohort, leaves it read-only and refreshes the list', () => {
    service.archiveCourseCohort.mockReturnValueOnce(
      of({
        id: 'cohort-1',
        courseBaseId: 'base-1',
        status: 'ARCHIVED',
        startDate: '2026-04-01',
        endDate: '2026-07-31',
      }),
    );
    component.isArchiveConfirmationOpen.set(true);

    component.archiveCohort();
    fixture.detectChanges();

    expect(service.archiveCourseCohort).toHaveBeenCalledWith('cohort-1');
    expect(facade.cohort()?.status).toBe('ARCHIVED');
    expect(facade.cohort()?.courseBaseName).toBe('Programación IV');
    expect(facade.cohort()?.professorRole).toBe('PROFESSOR');
    expect(component.isArchiveConfirmationOpen()).toBe(false);
    expect(component.isArchiving()).toBe(false);
    expect(cohortList.reload).toHaveBeenCalled();
    expect(text()).toContain('La cohorte quedó archivada y en solo lectura.');
    expect(component.readOnlyReason()).toContain('La cohorte está archivada');
  });

  it('shows why the backend rejected the archive and keeps the cohort active', () => {
    service.archiveCourseCohort.mockReturnValueOnce(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: {
              status: 409,
              code: 'MISSING_FINAL_ACADEMIC_STATUS',
              message: '2 enrollment(s)',
            },
          }),
      ),
    );
    component.isArchiveConfirmationOpen.set(true);

    component.archiveCohort();
    fixture.detectChanges();

    expect(component.archiveError()).toContain('Hay alumnos sin situación académica final');
    expect(text()).toContain('No se pudo archivar la cohorte');
    expect(facade.cohort()?.status).toBe('ACTIVE');
    expect(component.isArchiveConfirmationOpen()).toBe(false);
    expect(cohortList.reload).not.toHaveBeenCalled();
  });

  it('uses the cohort display name in the archive confirmation', () => {
    expect(component.cohortName()).toBe('Comisión 1');
  });

  it('does nothing when there is no active cohort', () => {
    facade.setCohort(null);

    component.save({ settings: { displayName: 'Otra' } });
    component.archiveCohort();

    expect(service.updateCohortConfiguration).not.toHaveBeenCalled();
    expect(service.archiveCourseCohort).not.toHaveBeenCalled();
  });
});
