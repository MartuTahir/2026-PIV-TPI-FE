import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';

import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import { HttpGenericService } from '../../../core/http/http-generic.service';
import { CohortParticipantsService } from './cohort-participants.service';

class HttpGenericServiceStub {
  patchEndpoint = '';
  patchBody: unknown;
  putEndpoint = '';
  putBody: unknown;
  resourceEndpoint = '';
  getCalls: { endpoint: string; context?: HttpContext }[] = [];
  getResponses = new Map<string, unknown>();

  get<T>(endpoint: string, options?: { context?: HttpContext }): import('rxjs').Observable<T> {
    this.getCalls.push({ endpoint, context: options?.context });
    return of(this.getResponses.get(endpoint) as T);
  }

  resource<T>(urlOrRequestFn: () => string | undefined): HttpResourceRef<T | undefined> {
    const res = urlOrRequestFn();
    this.resourceEndpoint = typeof res === 'string' ? res : '';
    return {} as HttpResourceRef<T | undefined>;
  }

  patch<T>(endpoint: string, body?: unknown): import('rxjs').Observable<T> {
    this.patchEndpoint = endpoint;
    this.patchBody = body;
    return of({ id: 'p-1', role: 'PROFESSOR' } as unknown as T);
  }

  put<T>(endpoint: string, body?: unknown): import('rxjs').Observable<T> {
    this.putEndpoint = endpoint;
    this.putBody = body;
    return of({ id: 'p-1', groupId: 'g-1' } as unknown as T);
  }
}

describe('CohortParticipantsService', () => {
  let service: CohortParticipantsService;
  let httpStub: HttpGenericServiceStub;

  beforeEach(() => {
    httpStub = new HttpGenericServiceStub();
    TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        CohortParticipantsService,
        { provide: HttpGenericService, useValue: httpStub },
      ],
    });
    service = TestBed.inject(CohortParticipantsService);
  });

  describe('getCohortParticipantsResource', () => {
    it('builds query endpoint with all parameters', () => {
      service.getCohortParticipantsResource(
        () => 'cohort-123',
        () => '  juan  ',
        () => 'STUDENT',
        () => 1,
        () => 20,
      );

      expect(httpStub.resourceEndpoint).toBe(
        '/course/course-cohorts/cohort-123/participants?page=1&size=20&role=STUDENT&search=juan',
      );
    });

    it('omits optional filters when empty and encodes cohort id', () => {
      service.getCohortParticipantsResource(
        () => 'cohorte/especial',
        () => '',
        () => '',
        () => 0,
        () => 10,
      );

      expect(httpStub.resourceEndpoint).toBe(
        '/course/course-cohorts/cohorte%2Fespecial/participants?page=0&size=10',
      );
    });

    it('returns empty string if cohortId is null or empty', () => {
      service.getCohortParticipantsResource(
        () => null,
        () => 'juan',
        () => 'STUDENT',
        () => 0,
        () => 10,
      );

      expect(httpStub.resourceEndpoint).toBe('');
    });
  });

  describe('getAllCohortParticipantsResource', () => {
    it('reads every page of the roster as one page, quietly when asked', async () => {
      const base = '/course/course-cohorts/cohort-1/participants';
      httpStub.getResponses.set(`${base}?page=0&size=100`, {
        content: [{ id: 'p1' }],
        page: 0,
        size: 100,
        totalElements: 2,
        totalPages: 2,
      });
      httpStub.getResponses.set(`${base}?page=1&size=100`, {
        content: [{ id: 'p2' }],
        page: 1,
        size: 100,
        totalElements: 2,
        totalPages: 2,
      });

      const roster = TestBed.runInInjectionContext(() =>
        service.getAllCohortParticipantsResource(() => 'cohort-1', { quiet: true }),
      );
      TestBed.tick();
      await TestBed.inject(ApplicationRef).whenStable();

      expect(roster.value()?.content.map(participant => participant.id)).toEqual(['p1', 'p2']);
      expect(httpStub.getCalls.map(call => call.endpoint)).toEqual([
        `${base}?page=0&size=100`,
        `${base}?page=1&size=100`,
      ]);
      expect(httpStub.getCalls[0].context?.get(SKIP_ERROR_TOAST)).toBe(true);
    });
  });

  describe('changeParticipantRole', () => {
    it('calls patch on role endpoint with payload', () => {
      let resultId = '';
      service
        .changeParticipantRole('cohort-1', 'part-2', { newRole: 'PROFESSOR' })
        .subscribe(res => {
          resultId = res.id;
        });

      expect(httpStub.patchEndpoint).toBe(
        '/course/course-cohorts/cohort-1/participants/part-2/role',
      );
      expect(httpStub.patchBody).toEqual({ newRole: 'PROFESSOR' });
      expect(resultId).toBe('p-1');
    });

    it('fails if cohortId or participantId is missing', () => {
      let errorMessage = '';
      service.changeParticipantRole('', 'p-1', { newRole: 'STUDENT' }).subscribe({
        error: (err: Error) => {
          errorMessage = err.message;
        },
      });

      expect(errorMessage).toContain('identificador del curso');
    });
  });

  describe('assignParticipantGroup', () => {
    it('calls put on group endpoint with payload', () => {
      let resultId = '';
      service
        .assignParticipantGroup('cohort-1', 'part-2', { cohortGroupId: 'g-9' })
        .subscribe(res => {
          resultId = res.id;
        });

      expect(httpStub.putEndpoint).toBe(
        '/course/course-cohorts/cohort-1/participants/part-2/group',
      );
      expect(httpStub.putBody).toEqual({ cohortGroupId: 'g-9' });
      expect(resultId).toBe('p-1');
    });

    it('fails if cohortId or participantId is missing', () => {
      let errorMessage = '';
      service.assignParticipantGroup('cohort-1', '', { cohortGroupId: null }).subscribe({
        error: (err: Error) => {
          errorMessage = err.message;
        },
      });

      expect(errorMessage).toContain('identificador del participante');
    });
  });

  describe('changeParticipantStatus', () => {
    it('calls patch on status endpoint with payload', () => {
      let resultId = '';
      service
        .changeParticipantStatus('cohort-1', 'part-2', { status: 'INACTIVE' })
        .subscribe(res => {
          resultId = res.id;
        });

      expect(httpStub.patchEndpoint).toBe(
        '/course/course-cohorts/cohort-1/participants/part-2/status',
      );
      expect(httpStub.patchBody).toEqual({ status: 'INACTIVE' });
      expect(resultId).toBe('p-1');
    });

    it('fails if cohortId or participantId is missing', () => {
      let errorMessage = '';
      service.changeParticipantStatus('', 'p-1', { status: 'INACTIVE' }).subscribe({
        error: (err: Error) => {
          errorMessage = err.message;
        },
      });

      expect(errorMessage).toContain('identificador del curso');
    });
  });
});
