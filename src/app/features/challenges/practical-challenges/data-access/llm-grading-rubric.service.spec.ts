import { TestBed } from '@angular/core/testing';
import { HttpResourceRequest } from '@angular/common/http';

import { Observable, catchError, firstValueFrom, of, throwError } from 'rxjs';

import { HttpGenericService, RequestOptions } from '../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import { ApiError, ProblemDetails } from '../../../../core/models/problem-details.model';

import {
  LLM_RUBRIC_TEMPLATE_ENDPOINT,
  LlmGradingRubricService,
  LlmRubricWriteError,
  attemptLlmCriteriaEndpoint,
  llmEvaluatorEndpoint,
  llmRubricEndpoint,
} from './llm-grading-rubric.service';
import { LlmGradingRubric, LlmGradingRubricRequest } from './llm-grading-rubric.models';
import { WriteHttpResponseError } from './write-http-error';

describe('LlmGradingRubricService', () => {
  interface CapturedPut {
    path: string;
    body: unknown;
    options?: RequestOptions;
  }

  const resourceCallbacks: (() => string | HttpResourceRequest | undefined)[] = [];
  let putResult$: Observable<unknown>;
  let getResult$: Observable<unknown>;
  let lastPut: CapturedPut | undefined;
  let lastGet: { path: string; options?: RequestOptions } | undefined;

  const httpStub = {
    resource: (urlOrRequestFn: () => string | HttpResourceRequest | undefined): object => {
      resourceCallbacks.push(urlOrRequestFn);
      return { reload: (): void => undefined };
    },
    get: (path: string, options?: RequestOptions): Observable<unknown> => {
      lastGet = { path, options };
      return getResult$;
    },
    put: (path: string, body: unknown, options?: RequestOptions): Observable<unknown> => {
      lastPut = { path, body, options };
      return putResult$;
    },
  };

  const request: LlmGradingRubricRequest = {
    criteria: [
      {
        criterionId: 'functional_correctness',
        label: 'Functional correctness',
        description: 'Satisfy the requirements.',
        weight: 70,
      },
      {
        criterionId: 'code_quality',
        label: 'Code quality',
        description: 'Clear naming.',
        weight: 30,
      },
    ],
    instructionSections: [
      { sectionId: 'course_guidance', title: 'Course guidance', content: 'Explain each score.' },
    ],
  };

  const stored: LlmGradingRubric = {
    ...request,
    rubricVersionId: 'version-1',
    challengeId: 'challenge-1',
    rubricVersion: 3,
    promptTemplateVersion: 'practical-grading-v2',
  };

  const problem = (status: number, detail: string): ApiError => {
    const body: ProblemDetails = {
      type: 'about:blank',
      title: 'Rejected',
      status,
      detail,
      instance: '',
      requestId: 'req-1',
    };
    return new ApiError(body, null);
  };

  beforeEach(() => {
    resourceCallbacks.length = 0;
    putResult$ = of(stored);
    getResult$ = of(stored);
    lastPut = undefined;
    lastGet = undefined;
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpStub }],
    });
  });

  const service = (): LlmGradingRubricService => TestBed.inject(LlmGradingRubricService);

  /** Resolves with the rejection of a request, so the assertion reads the mapped error. */
  const failureOf = (source: Observable<unknown>): Promise<unknown> =>
    firstValueFrom(source.pipe(catchError(error => of(error))));

  it('builds the endpoints of the challenge and the attempt', () => {
    expect(LLM_RUBRIC_TEMPLATE_ENDPOINT).toBe('/practical-challenge/llm-grading-rubric-template');
    expect(llmRubricEndpoint('c-1')).toBe('/practical-challenge/challenges/c-1/llm-grading-rubric');
    expect(llmEvaluatorEndpoint('c-1')).toBe(
      '/practical-challenge/challenges/c-1/llm-grading-evaluator',
    );
    expect(attemptLlmCriteriaEndpoint('a-1')).toBe(
      '/practical-challenge/attempts/a-1/llm-grading-rubric/criteria',
    );
  });

  it('keeps every read disabled until its id is given', () => {
    const api = service();
    api.rubric(() => undefined);
    api.evaluator(() => undefined);
    api.attemptCriteria(() => undefined);
    expect(resourceCallbacks.slice(-3).map(callback => callback())).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
  });

  it('reads the rubric of the selected challenge without the global toast', () => {
    const api = service();
    const rubric = api.rubric(() => 'c-1');
    expect(rubric).toBeTruthy();
    const built = resourceCallbacks.at(-1)!() as HttpResourceRequest;
    expect(built.url).toBe('/practical-challenge/challenges/c-1/llm-grading-rubric');
    expect(built.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('reads the stored rubric now and treats a 204 as no content', async () => {
    getResult$ = of(null);
    const result = await firstValueFrom(service().readRubric('c-1'));
    expect(lastGet?.path).toBe('/practical-challenge/challenges/c-1/llm-grading-rubric');
    expect(lastGet?.options?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(result).toBeNull();
  });

  it('maps a rejected rubric read to an error with its status', async () => {
    getResult$ = throwError(() => problem(403, 'Only the creator can read it'));
    const failure = (await failureOf(service().readRubric('c-1'))) as LlmRubricWriteError;
    expect(failure).toBeInstanceOf(LlmRubricWriteError);
    expect(failure.status).toBe(403);
    expect(failure.detail).toBe('Only the creator can read it');
  });

  it('reads the editable template without the global toast', async () => {
    const result = await firstValueFrom(service().readTemplate());
    expect(lastGet?.path).toBe('/practical-challenge/llm-grading-rubric-template');
    expect(lastGet?.options?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(result).toEqual(stored);
  });

  it('rejects an empty template answer as a protocol failure', async () => {
    getResult$ = of(null);
    const failure = await failureOf(service().readTemplate());
    expect(failure).toBeInstanceOf(WriteHttpResponseError);
  });

  it('saves the complete rubric and returns the stored version', async () => {
    const saved = await firstValueFrom(service().save('c-1', request));
    expect(lastPut?.path).toBe('/practical-challenge/challenges/c-1/llm-grading-rubric');
    expect(lastPut?.body).toEqual(request);
    expect(lastPut?.options?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(saved).toEqual(stored);
  });

  it('maps a rejected save to an error with its status', async () => {
    putResult$ = throwError(() => problem(400, 'The weights must total 100'));
    const failure = await failureOf(service().save('c-1', request));
    expect(failure).toBeInstanceOf(LlmRubricWriteError);
    const write = failure as LlmRubricWriteError;
    expect(write.status).toBe(400);
    expect(write.detail).toBe('The weights must total 100');
  });

  it('rejects an empty save answer as a protocol failure', async () => {
    putResult$ = of(undefined);
    const failure = await failureOf(service().save('c-1', request));
    expect(failure).toBeInstanceOf(WriteHttpResponseError);
  });

  it('selects the evaluator explicitly', async () => {
    putResult$ = of({ challengeId: 'c-1', evaluator: 'LLM' });
    const result = await firstValueFrom(service().selectEvaluator('c-1', 'LLM'));
    expect(lastPut?.path).toBe('/practical-challenge/challenges/c-1/llm-grading-evaluator');
    expect(lastPut?.body).toEqual({ evaluator: 'LLM' });
    expect(result).toEqual({ challengeId: 'c-1', evaluator: 'LLM' });
  });

  it('explains a refused evaluator selection', async () => {
    putResult$ = throwError(() => problem(400, 'LLM requires a configured rubric'));
    const failure = (await failureOf(
      service().selectEvaluator('c-1', 'LLM'),
    )) as LlmRubricWriteError;
    expect(failure).toBeInstanceOf(LlmRubricWriteError);
    expect(failure.status).toBe(400);
    expect(failure.detail).toBe('LLM requires a configured rubric');
  });
});
