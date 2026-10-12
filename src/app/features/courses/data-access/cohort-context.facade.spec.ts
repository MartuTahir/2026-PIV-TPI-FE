import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';

import { provideSpanishI18n, spanishI18n } from '../../../core/i18n/i18n-testing';
import { ApiError, ProblemDetails } from '../../../core/models/problem-details.model';

import { CohortContextFacade } from './cohort-context.facade';
import { CourseCohortDetail } from './cohort-detail.models';
import { CourseCohortResponse } from './course-cohort.models';
import { CoursesService } from './courses.service';

const es = spanishI18n();

function problemDetail(detail: string): ProblemDetails {
  return {
    type: 'https://api.utn.edu.ar/problems/validation',
    title: 'Validation failed',
    status: 400,
    detail,
    instance: '/course/course-cohorts/cohort-100/invitation-code',
    requestId: 'req-1',
  };
}

class CoursesServiceStub {
  cohortByIdResponse: Observable<CourseCohortDetail> = of({} as CourseCohortDetail);
  regenerateResponse: Observable<CourseCohortResponse> = of({} as CourseCohortResponse);
  lastRequestedId = '';
  callCount = 0;

  getCohortById(id: string): Observable<CourseCohortDetail> {
    this.lastRequestedId = id;
    this.callCount++;
    return this.cohortByIdResponse;
  }

  regenerateCalls = 0;

  regenerateInvitationCode(): Observable<CourseCohortResponse> {
    this.regenerateCalls++;
    return this.regenerateResponse;
  }
}

describe('CohortContextFacade', () => {
  let facade: CohortContextFacade;
  let coursesService: CoursesServiceStub;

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

  beforeEach(() => {
    coursesService = new CoursesServiceStub();

    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        CohortContextFacade,
        { provide: CoursesService, useValue: coursesService },
      ],
    });

    facade = TestBed.inject(CohortContextFacade);
  });

  it('initializes with default empty values', () => {
    expect(facade.cohort()).toBeNull();
    expect(facade.membership()).toBeNull();
    expect(facade.isLoading()).toBe(false);
    expect(facade.error()).toBeNull();
    expect(facade.isLoaded()).toBe(false);
  });

  it('loads cohort details successfully', () => {
    coursesService.cohortByIdResponse = of(mockCohort);

    facade.loadCohort('cohort-100');

    expect(coursesService.lastRequestedId).toBe('cohort-100');
    expect(facade.cohort()).toEqual(mockCohort);
    expect(facade.isLoaded()).toBe(true);
    expect(facade.isLoading()).toBe(false);
    expect(facade.error()).toBeNull();
  });

  it('does not re-request cohort if already loaded with same ID', () => {
    facade.setCohort(mockCohort);

    facade.loadCohort('cohort-100');

    expect(coursesService.callCount).toBe(0);
  });

  it('forces reload when force is true', () => {
    facade.setCohort(mockCohort);
    coursesService.cohortByIdResponse = of(mockCohort);

    facade.loadCohort('cohort-100', true);

    expect(coursesService.callCount).toBe(1);
    expect(coursesService.lastRequestedId).toBe('cohort-100');
  });

  it('handles error gracefully when getCohortById fails', () => {
    coursesService.cohortByIdResponse = throwError(() => ({ message: 'Error de servidor' }));

    facade.loadCohort('cohort-error');

    expect(facade.cohort()).toBeNull();
    expect(facade.error()).toBe('Error de servidor');
    expect(facade.isLoading()).toBe(false);
  });

  it('evaluates canWrite and roleLabel based on membership', () => {
    facade.setMembership({
      courseCohortId: 'cohort-100',
      role: 'GESTOR',
      canRead: true,
      canWrite: true,
    });
    expect(facade.canWrite()).toBe(true);
    expect(facade.isReadOnly()).toBe(false);
    expect(es.t(facade.roleLabel())).toBe('Gestor');

    facade.setMembership({
      courseCohortId: 'cohort-100',
      role: 'PROFESSOR_READ_ONLY',
      canRead: true,
      canWrite: false,
    });
    expect(facade.canWrite()).toBe(false);
    expect(facade.isReadOnly()).toBe(true);
    expect(es.t(facade.roleLabel())).toBe('Profesor Solo Lectura');

    facade.setMembership({
      courseCohortId: 'cohort-100',
      role: 'PROFESSOR',
      canRead: true,
      canWrite: true,
    });
    expect(facade.canWrite()).toBe(true);
    expect(es.t(facade.roleLabel())).toBe('Profesor');
  });

  it('leaves an archived cohort read-only without changing the role shown (CA6)', () => {
    facade.setCohort({ ...mockCohort, status: 'ARCHIVED' });
    facade.setMembership({
      courseCohortId: 'cohort-100',
      role: 'PROFESSOR',
      canRead: true,
      canWrite: true,
    });

    expect(facade.isArchived()).toBe(true);
    expect(facade.hasWriteRole()).toBe(true);
    expect(facade.canWrite()).toBe(false);
    expect(facade.isReadOnly()).toBe(true);
    expect(es.t(facade.roleLabel())).toBe('Profesor');
  });

  it('falls back to the cohort role while no membership is resolved', () => {
    facade.setCohort({ ...mockCohort, professorRole: 'PROFESSOR_READ_ONLY' });

    expect(facade.membership()).toBeNull();
    expect(facade.canWrite()).toBe(false);
    expect(facade.isReadOnly()).toBe(true);
  });

  it('clears state correctly', () => {
    facade.setCohort(mockCohort);
    facade.clear();

    expect(facade.cohort()).toBeNull();
    expect(facade.membership()).toBeNull();
    expect(facade.error()).toBeNull();
  });

  it('applies a saved configuration keeping the professor role', () => {
    facade.setCohort(mockCohort);

    facade.applyConfiguration({
      ...mockCohort,
      professorRole: undefined,
      endDate: '2026-08-01',
      settings: { displayName: 'Comisión 1' },
      aiEnabled: false,
    });

    expect(facade.cohort()?.settings).toEqual({ displayName: 'Comisión 1' });
    expect(facade.cohort()?.endDate).toBe('2026-08-01');
    expect(facade.cohort()?.aiEnabled).toBe(false);
    expect(facade.cohort()?.professorRole).toBe('PROFESSOR');
  });

  it('ignores a configuration saved for a different cohort', () => {
    facade.setCohort(mockCohort);

    facade.applyConfiguration({ ...mockCohort, id: 'other', settings: { displayName: 'Otra' } });

    expect(facade.cohort()?.settings).toBeUndefined();
  });

  it('merges the regenerated invitation code keeping the loaded detail', () => {
    facade.setCohort(mockCohort);
    coursesService.regenerateResponse = of({
      id: 'cohort-100',
      invitationCode: 'NEW-CODE',
    } as CourseCohortResponse);

    facade.regenerateInvitationCode();

    expect(facade.cohort()?.invitationCode).toBe('NEW-CODE');
    expect(facade.cohort()?.professorRole).toBe('PROFESSOR');
    expect(facade.isRegeneratingCode()).toBe(false);
    expect(facade.regenerateCodeError()).toBe('');
  });

  it('does not request a new invitation code for an archived cohort', () => {
    facade.setCohort({ ...mockCohort, status: 'ARCHIVED' });

    facade.regenerateInvitationCode();

    expect(coursesService.regenerateCalls).toBe(0);
    expect(facade.isRegeneratingCode()).toBe(false);
    expect(facade.cohort()?.invitationCode).toBe('INV-100');
  });

  it('does not request a new invitation code for a read-only professor', () => {
    facade.setCohort({ ...mockCohort, professorRole: 'PROFESSOR_READ_ONLY' });

    facade.regenerateInvitationCode();

    expect(coursesService.regenerateCalls).toBe(0);
  });

  it('surfaces the backend detail when regenerating the code fails', () => {
    facade.setCohort(mockCohort);
    coursesService.regenerateResponse = throwError(
      () => new ApiError(problemDetail('El código no se puede regenerar.'), 'validation'),
    );

    facade.regenerateInvitationCode();

    expect(facade.regenerateCodeError()).toBe('El código no se puede regenerar.');
    expect(facade.isRegeneratingCode()).toBe(false);
    expect(facade.cohort()?.invitationCode).toBe('INV-100');
  });
});
