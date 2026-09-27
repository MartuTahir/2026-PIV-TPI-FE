import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CohortFacade } from '../../data-access/cohort.facade';
import { CourseCohortDetail } from '../../data-access/cohort-detail.models';
import { UpdateCohortConfigurationRequest } from '../../data-access/cohort-settings.models';
import { CoursesService } from '../../data-access/courses.service';
import { CohortSettingsPageComponent } from './cohort-settings-page.component';

class CoursesServiceStub {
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
    await TestBed.configureTestingModule({
      imports: [CohortSettingsPageComponent],
      providers: [
        CohortContextFacade,
        { provide: CoursesService, useValue: service },
        { provide: CohortFacade, useValue: cohortList },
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

  it('does nothing when there is no active cohort', () => {
    facade.setCohort(null);

    component.save({ settings: { displayName: 'Otra' } });

    expect(service.updateCohortConfiguration).not.toHaveBeenCalled();
  });
});
