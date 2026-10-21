import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, HttpResourceRequest } from '@angular/common/http';

import { Observable, firstValueFrom, of, throwError } from 'rxjs';

import { HttpGenericService, RequestOptions } from '../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import { ApiError, ProblemDetails } from '../../../../core/models/problem-details.model';

import {
  ChallengeAuthoringService,
  ChallengeAuthoringWriteError,
  challengeListEndpoint,
  contentStatusEndpoint,
  templateFilesEndpoint,
  templateSyncEndpoint,
} from './challenge-authoring.service';
import { ChallengeType } from './practical-challenges.models';
import { WriteHttpResponseError } from './write-http-error';

describe('ChallengeAuthoringService', () => {
  interface HttpResourceStub {
    hasValue: () => boolean;
    value: () => undefined;
    isLoading: () => boolean;
    error: () => undefined;
    reload: () => void;
  }

  interface CapturedRequest {
    path: string;
    body?: unknown;
    options?: RequestOptions;
  }

  const resourceCallbacks: (() => string | HttpResourceRequest | undefined)[] = [];
  let challengePresent = false;
  let postResult$: Observable<unknown>;
  let patchResult$: Observable<unknown>;
  let lastPost: CapturedRequest | undefined;
  let lastPatch: CapturedRequest | undefined;

  const httpStub = {
    resource: (
      urlOrRequestFn: () => string | HttpResourceRequest | undefined,
    ): HttpResourceStub => {
      resourceCallbacks.push(urlOrRequestFn);
      return {
        hasValue: (): boolean => challengePresent,
        value: (): undefined => undefined,
        isLoading: (): boolean => false,
        error: (): undefined => undefined,
        reload: (): void => undefined,
      };
    },
    post: (path: string, body: unknown, options?: RequestOptions): Observable<unknown> => {
      lastPost = { path, body, options };
      return postResult$;
    },
    patch: (path: string, body: unknown, options?: RequestOptions): Observable<unknown> => {
      lastPatch = { path, body, options };
      return patchResult$;
    },
  };

  beforeEach(() => {
    resourceCallbacks.length = 0;
    challengePresent = false;
    postResult$ = of(undefined);
    patchResult$ = of(undefined);
    lastPost = undefined;
    lastPatch = undefined;
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpStub }],
    });
  });

  it('builds the authoring endpoints', () => {
    expect(challengeListEndpoint()).toBe('/practical-challenge/challenges');
    expect(templateFilesEndpoint('challenge-1')).toBe(
      '/practical-challenge/challenges/challenge-1/template/files',
    );
    expect(templateSyncEndpoint('challenge-1')).toBe(
      '/practical-challenge/challenges/challenge-1/template/sync',
    );
    expect(templateSyncEndpoint('challenge-1', 'Fix the starter')).toBe(
      '/practical-challenge/challenges/challenge-1/template/sync?message=Fix%20the%20starter',
    );
    expect(contentStatusEndpoint('challenge-1')).toBe(
      '/practical-challenge/challenges/challenge-1/content/status',
    );
  });

  it('keeps the challenge-scoped resources disabled until a challenge is selected', () => {
    const service = TestBed.inject(ChallengeAuthoringService);

    expect(resourceCallbacks[0]()).toBeUndefined();
    expect(resourceCallbacks[1]()).toBeUndefined();
    expect(resourceCallbacks[2]()).toBeUndefined();

    service.select('challenge-1');

    const challengeRequest = resourceCallbacks[0]();
    if (!challengeRequest || typeof challengeRequest === 'string') {
      throw new Error('Expected a challenge request with an HTTP context');
    }
    expect(challengeRequest.url).toBe('/practical-challenge/challenges/challenge-1');
    expect(challengeRequest.context?.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(resourceCallbacks[1]()).toBeUndefined();
    expect(resourceCallbacks[2]()).toBeUndefined();

    challengePresent = true;
    expect(resourceCallbacks[1]()).toBe(
      '/practical-challenge/challenges/challenge-1/template/files',
    );
    expect(resourceCallbacks[2]()).toBe(
      '/practical-challenge/challenges/challenge-1/content/status',
    );
  });

  describe('mutations', () => {
    it('sends the explicitly selected JavaScript language to Practical', async () => {
      const service = TestBed.inject(ChallengeAuthoringService);
      postResult$ = of({ id: 'challenge-1' });
      await firstValueFrom(
        service.ensureFromMotor(
          'challenge-1',
          'course-1',
          ChallengeType.AlgorithmsWithAutomaticTests,
          'cohort-1',
          'JAVASCRIPT',
        ),
      );
      expect(lastPost?.body).toEqual({
        challengeId: 'challenge-1',
        courseId: 'course-1',
        type: 'ALGORITHMS_WITH_AUTOMATIC_TESTS',
        courseCohortId: 'cohort-1',
        language: 'JAVASCRIPT',
      });
    });
    it('posts the Motor hand-off to the challenge collection endpoint', async () => {
      const service = TestBed.inject(ChallengeAuthoringService);
      postResult$ = of({ id: 'challenge-1' });

      const imported = await firstValueFrom(
        service.ensureFromMotor('challenge-1', 'course-1', ChallengeType.Refactoring),
      );

      expect(imported.id).toBe('challenge-1');
      expect(lastPost?.path).toBe('/practical-challenge/challenges');
      expect(lastPost?.body).toEqual({
        challengeId: 'challenge-1',
        courseId: 'course-1',
        type: 'REFACTORING',
      });
      // No opt-out: the shared case-converter interceptor converts this body to the snake wire.
      expect(lastPost?.options).toBeUndefined();
    });

    it('includes the course cohort in the Motor hand-off when the caller knows it', async () => {
      const service = TestBed.inject(ChallengeAuthoringService);
      postResult$ = of({ id: 'challenge-1' });

      await firstValueFrom(
        service.ensureFromMotor('challenge-1', 'course-1', ChallengeType.BugHunting, 'cohort-1'),
      );

      expect(lastPost?.body).toEqual({
        challengeId: 'challenge-1',
        courseId: 'course-1',
        type: 'BUG_HUNTING',
        courseCohortId: 'cohort-1',
      });
    });

    it('patches the statement of the selected challenge', async () => {
      const service = TestBed.inject(ChallengeAuthoringService);
      service.select('challenge-1');
      patchResult$ = of({ id: 'challenge-1', statement: 'Edited' });

      await firstValueFrom(service.updateStatement('Edited'));

      expect(lastPatch?.path).toBe('/practical-challenge/challenges/challenge-1');
      expect(lastPatch?.body).toEqual({ statement: 'Edited' });
      // No opt-out: the interceptor converts this body to the snake wire.
      expect(lastPatch?.options).toBeUndefined();
    });

    it('posts the files and the deleted paths to the template sync endpoint', async () => {
      const service = TestBed.inject(ChallengeAuthoringService);
      service.select('challenge-1');
      postResult$ = of({ commitSha: 'sha-1', branch: 'main', timestamp: 't' });

      await firstValueFrom(
        service.syncTemplate(
          [{ path: 'template/starter/Main.java', content: 'x' }],
          ['template/tests/private/case-2.json'],
        ),
      );

      expect(lastPost?.path).toBe('/practical-challenge/challenges/challenge-1/template/sync');
      expect(lastPost?.body).toEqual({
        files: [{ path: 'template/starter/Main.java', content: 'x' }],
        deletedPaths: ['template/tests/private/case-2.json'],
      });
    });

    it('rejects the challenge-scoped writes when no challenge has been selected', async () => {
      const service = TestBed.inject(ChallengeAuthoringService);

      const updateError = await firstValueFrom(service.updateStatement('x')).catch(
        (caught: unknown) => caught,
      );
      const syncError = await firstValueFrom(service.syncTemplate([])).catch(
        (caught: unknown) => caught,
      );

      expect((updateError as Error).message).toContain('No challenge selected');
      expect((syncError as Error).message).toContain('No challenge selected');
      expect(lastPost).toBeUndefined();
      expect(lastPatch).toBeUndefined();
    });

    it('maps a gateway problem to a ChallengeAuthoringWriteError with details and Retry-After', async () => {
      const service = TestBed.inject(ChallengeAuthoringService);
      service.select('challenge-1');
      const problem: ProblemDetails = {
        type: 'https://example.test/problems/invalid-content',
        title: 'Contenido incompleto',
        detail: 'Falta el código inicial.',
        status: 400,
        instance: '/challenges/challenge-1',
        requestId: 'req-1',
        retryAfterSeconds: 30,
      };
      patchResult$ = throwError(() => new ApiError(problem, 'validation'));

      const error = await firstValueFrom(service.updateStatement('x')).catch(
        (caught: unknown) => caught,
      );

      expect(error).toBeInstanceOf(ChallengeAuthoringWriteError);
      expect((error as ChallengeAuthoringWriteError).status).toBe(400);
      expect((error as ChallengeAuthoringWriteError).type).toBe(
        'https://example.test/problems/invalid-content',
      );
      expect((error as ChallengeAuthoringWriteError).title).toBe('Contenido incompleto');
      expect((error as ChallengeAuthoringWriteError).detail).toBe('Falta el código inicial.');
      expect((error as ChallengeAuthoringWriteError).retryAfter).toBe('30');
    });

    it('preserves the HTTP status for an empty error body', async () => {
      const service = TestBed.inject(ChallengeAuthoringService);
      service.select('challenge-1');
      patchResult$ = throwError(
        () => new HttpErrorResponse({ status: 409, statusText: 'Conflict', url: '/challenge-1' }),
      );

      const error = await firstValueFrom(service.updateStatement('x')).catch(
        (caught: unknown) => caught,
      );

      expect(error).toBeInstanceOf(ChallengeAuthoringWriteError);
      expect((error as ChallengeAuthoringWriteError).status).toBe(409);
      expect((error as Error).message).not.toContain('SyntaxError');
    });

    it('reports a successful response with no JSON body explicitly', async () => {
      const service = TestBed.inject(ChallengeAuthoringService);
      postResult$ = of(null);

      const error = await firstValueFrom(
        service.ensureFromMotor('challenge-1', 'course-1', ChallengeType.Refactoring),
      ).catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(WriteHttpResponseError);
      expect((error as Error).message).toContain('empty response body');
      expect((error as Error).message).not.toContain('SyntaxError');
    });

    it('reports a successful response with invalid JSON explicitly', async () => {
      const service = TestBed.inject(ChallengeAuthoringService);
      postResult$ = throwError(
        () => new HttpErrorResponse({ status: 200, statusText: 'OK', url: '/challenges' }),
      );

      const error = await firstValueFrom(
        service.ensureFromMotor('challenge-1', 'course-1', ChallengeType.Refactoring),
      ).catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(WriteHttpResponseError);
      expect((error as Error).message).toContain('invalid JSON response');
    });
  });
});
