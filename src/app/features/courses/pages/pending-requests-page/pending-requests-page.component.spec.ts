import { HttpResourceRef } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { ApiError, ProblemDetails } from '../../../../core/models/problem-details.model';

import { CohortContextFacade } from '../../data-access/cohort-context.facade';
import { CourseCohortDetail } from '../../data-access/cohort-detail.models';
import { EnrollmentPageResponse, EnrollmentResponse } from '../../data-access/enrollment.models';
import { CoursesService } from '../../data-access/courses.service';
import { PendingRequestsPageComponent } from './pending-requests-page.component';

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
      providers: [CohortContextFacade, { provide: CoursesService, useValue: service }],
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

  it('surfaces the backend detail when the decision fails', () => {
    service.approveEnrollmentException.mockReturnValueOnce(
      throwError(() => new ApiError(problemDetail('El motivo es obligatorio.'), 'validation')),
    );

    const request = pendingRequest();
    component.openDecision(request, 'approve');
    component.confirmDecision(request, 'x');

    expect(component.decisionRequestError()).toBe('El motivo es obligatorio.');
    expect(component.activeRequest()).not.toBeNull();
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

  it('clears a previous decision message when the filter changes', () => {
    component.decisionSuccessMessage.set('Decisión registrada');

    component.changeStatus('REJECTED');

    expect(component.decisionSuccessMessage()).toBe('');
  });
});
