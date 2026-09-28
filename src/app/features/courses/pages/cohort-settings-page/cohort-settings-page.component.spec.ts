import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CourseCohortResponse } from '../../data-access/course-cohort.models';
import { CoursesService } from '../../data-access/courses.service';
import { CohortSettingsPageComponent } from './cohort-settings-page.component';

describe('CohortSettingsPageComponent', () => {
  let fixture: ComponentFixture<CohortSettingsPageComponent>;
  let component: CohortSettingsPageComponent;
  let facade: CohortContextFacade;
  let activationResponse: Observable<CourseCohortResponse>;
  let requestedCohortId = '';

  beforeEach(async () => {
    activationResponse = of({
      id: 'cohort-1',
      courseBaseId: 'base-1',
      courseBaseName: 'Programación IV',
      status: 'ACTIVE',
      invitationCode: 'PIV-2026',
      startDate: '2026-03-01',
      endDate: '2026-07-15',
    });

    await TestBed.configureTestingModule({
      imports: [CohortSettingsPageComponent],
      providers: [
        CohortContextFacade,
        {
          provide: CoursesService,
          useValue: {
            activateCourseCohort: (cohortId: string): Observable<CourseCohortResponse> => {
              requestedCohortId = cohortId;
              return activationResponse;
            },
          },
        },
      ],
    }).compileComponents();

    facade = TestBed.inject(CohortContextFacade);
    facade.setCohort({
      id: 'cohort-1',
      courseBaseId: 'base-1',
      courseBaseName: 'Programación IV',
      status: 'DRAFT',
      startDate: '2026-03-01',
      endDate: '2026-07-15',
      professorRole: 'GESTOR',
    });
    facade.setMembership({
      courseCohortId: 'cohort-1',
      role: 'GESTOR',
      canRead: true,
      canWrite: true,
    });

    fixture = TestBed.createComponent(CohortSettingsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('enables activation for a manager when the cohort is a draft', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const button = compiled.querySelector<HTMLElement>(
      'generic-button[aria-label="Activar cohorte"]',
    )!;

    expect(component.activationDisabled()).toBe(false);
    expect(button.textContent).toContain('Activar cohorte');
  });

  it('activates the current cohort and updates its state', () => {
    component.openConfirmation();
    component.activateCohort();

    expect(requestedCohortId).toBe('cohort-1');
    expect(facade.cohort()?.status).toBe('ACTIVE');
    expect(facade.cohort()?.invitationCode).toBe('PIV-2026');
    expect(component.successMessage()).toContain('quedó activa');
    expect(component.isConfirmationOpen()).toBe(false);
  });

  it('shows a friendly calibration error returned by the backend', () => {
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
    facade.setMembership({
      courseCohortId: 'cohort-1',
      role: 'PROFESSOR',
      canRead: true,
      canWrite: true,
    });
    facade.setCohort({ ...facade.cohort()!, professorRole: 'PROFESSOR' });
    fixture.detectChanges();

    expect(component.activationDisabled()).toBe(true);
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Solo el Gestor');
  });
});
