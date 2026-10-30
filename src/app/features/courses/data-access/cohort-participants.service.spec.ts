import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { computed } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import { HttpGenericService } from '../../../core/http/http-generic.service';
import { CohortParticipantsService } from './cohort-participants.service';

class HttpGenericServiceStub {
  patchEndpoint = '';
  patchBody: unknown;
  putEndpoint = '';
  putBody: unknown;
  resourceEndpoint = '';
  requestFn: () => string | HttpResourceRequest | undefined = () => undefined;

  resource<T>(
    urlOrRequestFn: () => string | HttpResourceRequest | undefined,
  ): HttpResourceRef<T | undefined> {
    this.requestFn = urlOrRequestFn;
    const res = urlOrRequestFn();
    this.resourceEndpoint = typeof res === 'string' ? res : (res?.url ?? '');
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

    it('builds a new request, with the same filters, after the participants changed elsewhere', () => {
      service.getCohortParticipantsResource(
        () => 'cohort-123',
        () => '',
        () => 'GESTOR',
      );
      // httpResource tracks the request like a computed: a new value is what makes it load again.
      const request = computed(() => httpStub.requestFn());
      const before = request();

      expect(request()).toBe(before);

      service.participantsChanged();
      const after = request();

      expect(after).not.toBe(before);
      expect(after).toEqual(before);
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
});
