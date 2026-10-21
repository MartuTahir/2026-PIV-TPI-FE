import { TestBed } from '@angular/core/testing';
import { HttpResourceRequest } from '@angular/common/http';

import { Observable, firstValueFrom, of, throwError } from 'rxjs';

import { HttpGenericService, RequestOptions } from '../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import { ApiError, ProblemDetails } from '../../../../core/models/problem-details.model';

import {
  RubricAuthoringService,
  RubricWriteError,
  challengeRubricEndpoint,
  evaluationProfilesEndpoint,
} from './rubric-authoring.service';
import {
  EvaluationRubricRequest,
  EvaluationRubricResponse,
  RUBRIC_COMMON_STYLE_CHECKS,
} from './rubric-authoring.models';
import { WriteHttpResponseError } from './write-http-error';

describe('RubricAuthoringService', () => {
  interface CapturedPut {
    path: string;
    body: unknown;
    options?: RequestOptions;
  }

  interface ResourceOptions {
    parse?: (value: unknown) => unknown;
  }

  const resourceCallbacks: (() => string | HttpResourceRequest | undefined)[] = [];
  const resourceOptions: (ResourceOptions | undefined)[] = [];
  let putResult$: Observable<unknown>;
  let lastPut: CapturedPut | undefined;

  const httpStub = {
    resource: (
      urlOrRequestFn: () => string | HttpResourceRequest | undefined,
      options?: ResourceOptions,
    ): object => {
      resourceCallbacks.push(urlOrRequestFn);
      resourceOptions.push(options);
      return { reload: (): void => undefined };
    },
    put: (path: string, body: unknown, options?: RequestOptions): Observable<unknown> => {
      lastPut = { path, body, options };
      return putResult$;
    },
  };

  const stored: EvaluationRubricResponse = {
    mode: 'custom',
    evaluationProfileId: 'profile-1',
    profileName: 'Introductory',
    profileVersion: 1,
    presetName: 'introductory',
    presetVersion: 1,
    language: 'java',
    correctnessThreshold: 60,
    weights: { correctness: 60, performance: 20, complexity: 10, style: 10 },
    styleChecks: ['NAMING', 'LONG_METHOD', 'DUPLICATE_LITERAL'],
  };
  const request: EvaluationRubricRequest = {
    mode: 'custom',
    presetName: 'introductory',
    presetVersion: 1,
    weights: stored.weights,
  };

  const problem = (status: number): ApiError => {
    const body: ProblemDetails = {
      type: 'about:blank',
      title: 'Conflict',
      status,
      detail: 'The rubric changed',
      instance: '',
      requestId: 'req-1',
    };
    return new ApiError(body, null);
  };

  beforeEach(() => {
    resourceCallbacks.length = 0;
    resourceOptions.length = 0;
    putResult$ = of(stored);
    lastPut = undefined;
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpStub }],
    });
  });

  it('builds the rubric endpoints on the practical-challenge path', () => {
    expect(evaluationProfilesEndpoint()).toBe('/practical-challenge/evaluation-profiles');
    expect(challengeRubricEndpoint('challenge-1')).toBe(
      '/practical-challenge/challenges/challenge-1/evaluation-rubric',
    );
  });

  it('gives the reads the common criteria when the backend does not report any', () => {
    TestBed.inject(RubricAuthoringService);
    const [profilesOptions, rubricOptions] = resourceOptions;
    const { styleChecks: _omitted, ...legacy } = stored;

    expect(rubricOptions?.parse?.(legacy)).toEqual({
      ...legacy,
      styleChecks: RUBRIC_COMMON_STYLE_CHECKS,
    });
    expect(profilesOptions?.parse?.([legacy, stored])).toEqual([
      { ...legacy, styleChecks: RUBRIC_COMMON_STYLE_CHECKS },
      stored,
    ]);
  });

  it('keeps both reads disabled until a challenge is selected', () => {
    const service = TestBed.inject(RubricAuthoringService);
    const [profiles, rubric] = resourceCallbacks;

    expect(profiles()).toBeUndefined();
    expect(rubric()).toBeUndefined();

    service.select('challenge-1');

    const profilesRequest = profiles();
    const rubricRequest = rubric();
    if (
      !profilesRequest ||
      typeof profilesRequest === 'string' ||
      !rubricRequest ||
      typeof rubricRequest === 'string'
    ) {
      throw new Error('Expected requests with an HTTP context');
    }
    expect(profilesRequest.url).toBe('/practical-challenge/evaluation-profiles');
    expect(rubricRequest.url).toBe('/practical-challenge/challenges/challenge-1/evaluation-rubric');
    expect(profilesRequest.context?.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(rubricRequest.context?.get(SKIP_ERROR_TOAST)).toBe(true);

    service.select(undefined);
    expect(profiles()).toBeUndefined();
    expect(rubric()).toBeUndefined();
  });

  describe('save', () => {
    it('puts the request to the challenge rubric endpoint and returns the stored rubric', async () => {
      const service = TestBed.inject(RubricAuthoringService);
      service.select('challenge-1');

      const saved = await firstValueFrom(service.save(request));

      expect(saved).toEqual(stored);
      expect(lastPut?.path).toBe('/practical-challenge/challenges/challenge-1/evaluation-rubric');
      // No opt-out of the case converter: the interceptor maps this body to the snake wire.
      expect(lastPut?.body).toEqual(request);
      expect(lastPut?.options?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
    });

    it('falls back to the common criteria when the response does not report any', async () => {
      const service = TestBed.inject(RubricAuthoringService);
      service.select('challenge-1');
      const { styleChecks: _omitted, ...legacy } = stored;
      putResult$ = of(legacy);

      const saved = await firstValueFrom(service.save(request));

      expect(saved.styleChecks).toEqual(RUBRIC_COMMON_STYLE_CHECKS);
    });

    it('omits style_checks for a preset: the backend rejects them there', async () => {
      const service = TestBed.inject(RubricAuthoringService);
      service.select('challenge-1');
      const preset: EvaluationRubricRequest = {
        mode: 'preset',
        presetName: 'advanced',
        presetVersion: 1,
      };

      await firstValueFrom(service.save(preset));

      expect(lastPut?.body).toEqual(preset);
      expect(Object.keys(lastPut?.body as object)).not.toContain('styleChecks');
    });

    it('sends the chosen style criteria, optional ones included, for a custom rubric', async () => {
      const service = TestBed.inject(RubricAuthoringService);
      service.select('challenge-1');
      const custom: EvaluationRubricRequest = {
        ...request,
        styleChecks: ['NAMING', 'UNUSED_CODE', 'LARGE_CLASS'],
      };

      await firstValueFrom(service.save(custom));

      expect((lastPut?.body as EvaluationRubricRequest).styleChecks).toEqual([
        'NAMING',
        'UNUSED_CODE',
        'LARGE_CLASS',
      ]);
    });

    it('sends an empty list when the Style weight is 0', async () => {
      const service = TestBed.inject(RubricAuthoringService);
      service.select('challenge-1');

      await firstValueFrom(service.save({ ...request, styleChecks: [] }));

      expect((lastPut?.body as EvaluationRubricRequest).styleChecks).toEqual([]);
    });

    it('surfaces a 400 with the reason the backend gives', async () => {
      const service = TestBed.inject(RubricAuthoringService);
      service.select('challenge-1');
      putResult$ = throwError(() => problem(400));

      const failure = await firstValueFrom(service.save(request)).catch((error: unknown) => error);

      expect(failure).toBeInstanceOf(RubricWriteError);
      expect((failure as RubricWriteError).status).toBe(400);
      expect((failure as RubricWriteError).detail).toBe('The rubric changed');
    });

    it('fails without a selected challenge', async () => {
      const service = TestBed.inject(RubricAuthoringService);

      const failure = await firstValueFrom(service.save(request)).catch((error: unknown) => error);

      expect(failure).toBeInstanceOf(Error);
      expect((failure as Error).message).toContain('No challenge selected');
      expect(lastPut).toBeUndefined();
    });

    it('surfaces a 409 conflict with its status', async () => {
      const service = TestBed.inject(RubricAuthoringService);
      service.select('challenge-1');
      putResult$ = throwError(() => problem(409));

      const failure = await firstValueFrom(service.save(request)).catch((error: unknown) => error);

      expect(failure).toBeInstanceOf(RubricWriteError);
      expect((failure as RubricWriteError).status).toBe(409);
    });

    it('rejects an empty response body', async () => {
      const service = TestBed.inject(RubricAuthoringService);
      service.select('challenge-1');
      putResult$ = of(null);

      const failure = await firstValueFrom(service.save(request)).catch((error: unknown) => error);

      expect(failure).toBeInstanceOf(WriteHttpResponseError);
    });
  });
});
