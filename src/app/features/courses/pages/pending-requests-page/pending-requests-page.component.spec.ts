import { HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ApiError, ProblemDetails } from '../../../../core/models/problem-details.model';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CourseCohortDetail } from '../../data-access/cohort-detail.models';
import { EnrollmentPageResponse, EnrollmentResponse } from '../../data-access/enrollment.models';
import { CoursesService } from '../../data-access/courses.service';
import { PendingRequestsPageComponent } from './pending-requests-page.component';

const DECISION_ERROR =
  'No se pudo registrar la decisión. Recargá la lista para ver si la inscripción ya cambió de estado y volvé a intentar.';

function problemDetail(detail: string): ProblemDetails {
  return {
    type: 'https://api.utn.edu.ar/problems/validation',
    title: 'Validation failed',
    status: 400,
    detail,
    instance: '/course/enrollments/enroll-1/approve-exception',
    requestId: 'req-1',
  };
}

function pendingRequest(overrides: Partial<EnrollmentResponse> = {}): EnrollmentResponse {
  return {
    id: 'enroll-1',
    courseCohortId: 'cohort-100',
    studentId: 'student-1',
    studentNumber: '12345',
    status: 'PENDING',
    enrollmentType: 'INVITATION_CODE',
    active: true,
    createdAt: '2026-05-01T10:00:00Z',
    ...overrides,
  };
}

class CoursesServiceStub {
  readonly enrollmentsValue = signal<EnrollmentPageResponse | undefined>({
    content: [pendingRequest()],
    page: 0,
    size: 20,
    totalElements: 1,
    totalPages: 1,
  });
  readonly enrollmentsLoading = signal(false);
  readonly enrollmentsError = signal<unknown>(undefined);
  readonly reload = vi.fn(() => undefined);

  readonly enrollmentsResource = {
    value: this.enrollmentsValue,
    isLoading: this.enrollmentsLoading,
    error: this.enrollmentsError,
    reload: this.reload,
  } as unknown as HttpResourceRef<EnrollmentPageResponse | undefined>;

  getCohortEnrollmentsResource = vi.fn(() => this.enrollmentsResource);

  approveEnrollmentException = vi.fn(
    (enrollmentId: string, reason: string): Observable<EnrollmentResponse> =>
      of({ ...pendingRequest(), id: enrollmentId, status: 'VALIDATED', decisionReason: reason }),
  );

  rejectEnrollment = vi.fn((enrollmentId: string, reason: string): Observable<EnrollmentResponse> =>
    of({ ...pendingRequest(), id: enrollmentId, status: 'REJECTED', decisionReason: reason }),
  );

  withdrawEnrollment = vi.fn(
    (enrollmentId: string, reason: string): Observable<EnrollmentResponse> =>
      of({
        ...pendingRequest(),
        id: enrollmentId,
        status: 'VALIDATED',
        active: false,
        decisionReason: reason,
      }),
  );
}

describe('PendingRequestsPageComponent', () => {
  let fixture: ComponentFixture<PendingRequestsPageComponent>;
  let component: PendingRequestsPageComponent;
  let facade: CohortContextFacade;
  let service: CoursesServiceStub;

  const mockCohort: CourseCohortDetail = {
    id: 'cohort-100',
    courseBaseId: 'base-1',
    courseBaseName: 'Programación IV',
    status: 'ACTIVE',
    startDate: '2026-03-01',
    endDate: '2026-07-15',
    invitationCode: 'INV-100',
    professorRole: 'PROFESSOR',
  };

  function grantWrite(canWrite: boolean): void {
    facade.setMembership({
      courseCohortId: 'cohort-100',
      role: canWrite ? 'PROFESSOR' : 'PROFESSOR_READ_ONLY',
      canRead: true,
      canWrite,
    });
  }

  beforeEach(async () => {
    service = new CoursesServiceStub();
    await TestBed.configureTestingModule({
      imports: [PendingRequestsPageComponent],
      providers: [
        provideSpanishI18n(),
        CohortContextFacade,
        { provide: CoursesService, useValue: service },
      ],
    }).compileComponents();

    facade = TestBed.inject(CohortContextFacade);
    facade.setCohort(mockCohort);
    grantWrite(true);

    fixture = TestBed.createComponent(PendingRequestsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('lists the pending requests with the legajo', () => {
    expect(component.requests().length).toBe(1);
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Legajo 12345');
  });

  it('shows when the request was made but never the id of the student', () => {
    const studentId = '123e4567-e89b-12d3-a456-426614174000';
    service.enrollmentsValue.update(page => ({
      ...page!,
      content: [pendingRequest({ studentId, studentNumber: undefined })],
    }));
    fixture.detectChanges();

    const body = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(body).toContain('Solicitado el');
    expect(body).not.toContain(studentId);
    expect(body).not.toContain('ID de alumno');
  });

  it('approves a request sending the mandatory reason', () => {
    const request = pendingRequest();
    component.openDecision(request, 'approve');
    component.confirmDecision(request, 'Documentación válida');

    expect(service.approveEnrollmentException).toHaveBeenCalledWith(
      'enroll-1',
      'Documentación válida',
    );
    expect(service.rejectEnrollment).not.toHaveBeenCalled();
    expect(component.decisionSuccessMessage()).toContain('aprobada');
    expect(component.activeRequest()).toBeNull();
    expect(service.reload).toHaveBeenCalled();
  });

  it('rejects a request sending the mandatory reason', () => {
    const request = pendingRequest({ id: 'enroll-2' });
    component.openDecision(request, 'reject');
    component.confirmDecision(request, 'Fuera de padrón');

    expect(service.rejectEnrollment).toHaveBeenCalledWith('enroll-2', 'Fuera de padrón');
    expect(service.approveEnrollmentException).not.toHaveBeenCalled();
    expect(component.decisionSuccessMessage()).toContain('rechazada');
  });

  it('shows the screen text instead of the backend detail when the decision fails', () => {
    service.approveEnrollmentException.mockReturnValueOnce(
      throwError(() => new ApiError(problemDetail('Reason must not be blank'), 'validation')),
    );

    const request = pendingRequest();
    component.openDecision(request, 'approve');
    component.confirmDecision(request, 'x');

    expect(component.decisionRequestError()).toBe(DECISION_ERROR);
    expect(component.decisionRequestError()).not.toContain('Reason must not be blank');
    expect(component.activeRequest()).not.toBeNull();
  });

  it('shows the text of the backend code when the decision is refused', () => {
    service.rejectEnrollment.mockReturnValueOnce(
      throwError(
        () =>
          new ApiError(
            {
              ...problemDetail('Enrollment enroll-1 is not PENDING'),
              type: 'https://api.utn.edu.ar/problems/enrollment-invalid-state',
              status: 409,
              code: 'COURSE_ENROLLMENT_INVALID_STATE',
            },
            null,
          ),
      ),
    );

    const request = pendingRequest();
    component.openDecision(request, 'reject');
    component.confirmDecision(request, 'Fuera de padrón');

    expect(component.decisionRequestError()).toBe(
      'La inscripción ya está en ese estado o no admite este cambio. Recargá la lista.',
    );
  });

  it('hides the approve and reject actions without write permission', () => {
    grantWrite(false);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).not.toContain('Aprobar');
    expect(compiled.textContent).not.toContain('Rechazar');
  });

  it('ignores opening the decision modal without write permission', () => {
    grantWrite(false);

    component.openDecision(pendingRequest(), 'approve');

    expect(component.activeRequest()).toBeNull();
    expect(component.decisionMode()).toBeNull();
  });

  it('starts on the pending filter, which is what the page is entered for', () => {
    expect(component.statusFilter()).toBe('PENDING');
  });

  it('switches the filter so the validated enrollments can be listed', () => {
    component.changeStatus('VALIDATED');

    expect(component.statusFilter()).toBe('VALIDATED');
  });

  it('hides the decision actions on an enrollment that is already resolved', () => {
    service.enrollmentsValue.set({
      content: [pendingRequest({ status: 'VALIDATED' })],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    });
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).not.toContain('Aprobar');
    expect(compiled.textContent).not.toContain('Rechazar');
    expect(compiled.textContent).toContain('Validada');
  });

  function listValidated(overrides: Partial<EnrollmentResponse> = {}): void {
    service.enrollmentsValue.set({
      content: [pendingRequest({ status: 'VALIDATED', ...overrides })],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    });
    fixture.detectChanges();
  }

  it('offers the withdrawal on a validated enrollment', () => {
    listValidated();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Dar de baja');
  });

  it('does not offer the withdrawal on a pending enrollment', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).not.toContain('Dar de baja');
  });

  it('hides the withdrawal from a read-only professor', () => {
    grantWrite(false);
    listValidated();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).not.toContain('Dar de baja');
  });

  it('withdraws a validated enrollment sending the mandatory reason', () => {
    const enrollment = pendingRequest({ id: 'enroll-3', status: 'VALIDATED' });
    component.openDecision(enrollment, 'withdraw');
    component.confirmDecision(enrollment, 'Abandono de la cursada');

    expect(service.withdrawEnrollment).toHaveBeenCalledWith('enroll-3', 'Abandono de la cursada');
    expect(service.rejectEnrollment).not.toHaveBeenCalled();
    expect(service.approveEnrollmentException).not.toHaveBeenCalled();
    expect(component.decisionSuccessMessage()).toContain('dada de baja');
    expect(component.activeRequest()).toBeNull();
    expect(service.reload).toHaveBeenCalled();
  });

  it('keeps the modal open with the screen text when the withdrawal fails without a code', () => {
    service.withdrawEnrollment.mockReturnValueOnce(
      throwError(
        () =>
          new ApiError(
            {
              ...problemDetail('Enrollment is already withdrawn'),
              type: 'about:blank',
              status: 409,
            },
            null,
          ),
      ),
    );

    const enrollment = pendingRequest({ status: 'VALIDATED' });
    component.openDecision(enrollment, 'withdraw');
    component.confirmDecision(enrollment, 'Motivo');

    expect(component.decisionRequestError()).toBe(DECISION_ERROR);
    expect(component.activeRequest()).not.toBeNull();
  });

  it('clears a previous decision message when the filter changes', () => {
    component.decisionSuccessMessage.set('Decisión registrada');

    component.changeStatus('REJECTED');

    expect(component.decisionSuccessMessage()).toBe('');
  });
});
