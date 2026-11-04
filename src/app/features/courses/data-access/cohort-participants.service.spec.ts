import { HttpResourceRef, HttpResourceRequest } from '@angular/common/http';
import { ApplicationRef, signal } from '@angular/core';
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

  resource<T>(
    urlOrRequestFn: () => string | HttpResourceRequest | undefined,
  ): HttpResourceRef<T | undefined> {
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

  /** The pages of participants the stub answers, by page index. */
  pages: { content: { id: string }[]; page: number; totalPages: number; totalElements: number }[] =
    [];
  readonly getEndpoints: string[] = [];

  get<T>(endpoint: string): import('rxjs').Observable<T> {
    this.getEndpoints.push(endpoint);
    const page = Number(new URLSearchParams(endpoint.split('?')[1]).get('page'));
    return of(this.pages[page] as unknown as T);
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

  describe('getAllCohortParticipantsResource', () => {
    it('reads every page, so the participants past the first 100 are listed too', async () => {
      const rows = (from: number, count: number): { id: string }[] =>
        Array.from({ length: count }, (_, index) => ({ id: `p-${from + index}` }));
      httpStub.pages = [
        { content: rows(0, 100), page: 0, totalPages: 3, totalElements: 230 },
        { content: rows(100, 100), page: 1, totalPages: 3, totalElements: 230 },
        { content: rows(200, 30), page: 2, totalPages: 3, totalElements: 230 },
      ];

      const resource = TestBed.runInInjectionContext(() =>
        service.getAllCohortParticipantsResource(() => 'cohort-9'),
      );
      TestBed.tick();
      await TestBed.inject(ApplicationRef).whenStable();

      expect(httpStub.getEndpoints).toEqual([
        '/course/course-cohorts/cohort-9/participants?page=0&size=100',
        '/course/course-cohorts/cohort-9/participants?page=1&size=100',
        '/course/course-cohorts/cohort-9/participants?page=2&size=100',
      ]);
      expect(resource.value()?.content.length).toBe(230);
      expect(resource.value()?.totalElements).toBe(230);
    });

    it('reads the roster again when the refresh signal changes, with the same cohort', async () => {
      httpStub.pages = [{ content: [{ id: 'p-0' }], page: 0, totalPages: 1, totalElements: 1 }];
      const refresh = signal(0);

      TestBed.runInInjectionContext(() =>
        service.getAllCohortParticipantsResource(
          () => 'cohort-9',
          () => refresh(),
        ),
      );
      TestBed.tick();
      await TestBed.inject(ApplicationRef).whenStable();
      refresh.update(count => count + 1);
      TestBed.tick();
      await TestBed.inject(ApplicationRef).whenStable();

      expect(httpStub.getEndpoints).toEqual([
        '/course/course-cohorts/cohort-9/participants?page=0&size=100',
        '/course/course-cohorts/cohort-9/participants?page=0&size=100',
      ]);
    });

    it('asks nothing without a cohort', () => {
      TestBed.runInInjectionContext(() => service.getAllCohortParticipantsResource(() => null));
      TestBed.tick();

      expect(httpStub.getEndpoints).toEqual([]);
    });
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
