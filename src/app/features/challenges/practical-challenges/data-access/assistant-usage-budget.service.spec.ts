import { TestBed } from '@angular/core/testing';
import { HttpResourceRequest } from '@angular/common/http';

import { Observable, catchError, firstValueFrom, of } from 'rxjs';

import { HttpGenericService, RequestOptions } from '../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import { ApiError, ProblemDetails } from '../../../../core/models/problem-details.model';

import {
  ASSISTANT_USAGE_BUDGET_MAX,
  AssistantUsageBudget,
  budgetDraftOf,
  budgetFieldOf,
  budgetIssueOf,
  budgetRequestOf,
} from './assistant-usage-budget.models';
import {
  AssistantUsageBudgetService,
  AssistantUsageBudgetWriteError,
  assistantUsageBudgetEndpoint,
} from './assistant-usage-budget.service';
import { WriteHttpResponseError } from './write-http-error';

describe('AssistantUsageBudgetService', () => {
  const resourceCallbacks: (() => string | HttpResourceRequest | undefined)[] = [];
  let putResult$: Observable<unknown>;
  let lastPut: { path: string; body: unknown; options?: RequestOptions } | undefined;

  const httpStub = {
    resource: (urlOrRequestFn: () => string | HttpResourceRequest | undefined): object => {
      resourceCallbacks.push(urlOrRequestFn);
      return { reload: (): void => undefined };
    },
    put: (path: string, body: unknown, options?: RequestOptions): Observable<unknown> => {
      lastPut = { path, body, options };
      return putResult$;
    },
  };

  const stored: AssistantUsageBudget = {
    challengeId: 'c-1',
    maxTurns: 5,
    maxSteps: null,
    updatedAt: '2026-11-18T15:00:00Z',
  };

  const problem = (status: number): ApiError => {
    const body: ProblemDetails = {
      type: 'about:blank',
      title: 'Rejected',
      status,
      detail: 'No',
      instance: '',
      requestId: 'req-1',
    };
    return new ApiError(body, null);
  };

  beforeEach(() => {
    resourceCallbacks.length = 0;
    putResult$ = of(stored);
    lastPut = undefined;
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpStub }],
    });
  });

  const service = (): AssistantUsageBudgetService => TestBed.inject(AssistantUsageBudgetService);

  const failureOf = (source: Observable<unknown>): Promise<unknown> =>
    firstValueFrom(source.pipe(catchError(error => of(error))));

  it('builds the endpoint of the challenge', () => {
    expect(assistantUsageBudgetEndpoint('c-1')).toBe(
      '/practical-challenge/challenges/c-1/assistant-usage-budget',
    );
  });

  it('keeps the read disabled until the id is given', () => {
    service().budget(() => undefined);
    expect(resourceCallbacks.at(-1)!()).toBeUndefined();
  });

  it('reads the budget of the challenge without the global toast', () => {
    service().budget(() => 'c-1');
    const built = resourceCallbacks.at(-1)!() as HttpResourceRequest;
    expect(built.url).toBe('/practical-challenge/challenges/c-1/assistant-usage-budget');
    expect(built.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('replaces the budget with null for unlimited and returns the stored one', async () => {
    const request = { maxTurns: 5, maxSteps: null };
    const result = await firstValueFrom(service().save('c-1', request));
    expect(result).toEqual(stored);
    expect(lastPut?.path).toBe('/practical-challenge/challenges/c-1/assistant-usage-budget');
    expect(lastPut?.body).toEqual(request);
    expect(lastPut?.options?.context?.get(SKIP_ERROR_TOAST)).toBe(true);
  });

  it('maps a rejection to an error that carries the status', async () => {
    putResult$ = new Observable(subscriber => subscriber.error(problem(404)));
    const failure = await failureOf(service().save('c-1', { maxTurns: null, maxSteps: null }));
    expect(failure).toBeInstanceOf(AssistantUsageBudgetWriteError);
    expect((failure as AssistantUsageBudgetWriteError).status).toBe(404);
  });

  it('refuses an empty body', async () => {
    putResult$ = of(null);
    const failure = await failureOf(service().save('c-1', { maxTurns: null, maxSteps: null }));
    expect(failure).toBeInstanceOf(WriteHttpResponseError);
  });
});

describe('assistant usage budget validation', () => {
  it('accepts unlimited without a value and whole numbers inside the range', () => {
    expect(budgetIssueOf('maxTurns', { mode: 'unlimited', value: '' })).toBeNull();
    expect(budgetIssueOf('maxTurns', { mode: 'custom', value: '1' })).toBeNull();
    expect(
      budgetIssueOf('maxTurns', {
        mode: 'custom',
        value: String(ASSISTANT_USAGE_BUDGET_MAX.maxTurns),
      }),
    ).toBeNull();
    expect(
      budgetIssueOf('maxSteps', {
        mode: 'custom',
        value: String(ASSISTANT_USAGE_BUDGET_MAX.maxSteps),
      }),
    ).toBeNull();
  });

  it('rejects an empty custom value, zero, decimals, text and values over the ceiling', () => {
    const custom = (value: string) => ({ mode: 'custom' as const, value });
    expect(budgetIssueOf('maxTurns', custom(' '))).toBe('required');
    expect(budgetIssueOf('maxTurns', custom('0'))).toBe('too-small');
    expect(budgetIssueOf('maxTurns', custom('2.5'))).toBe('not-integer');
    expect(budgetIssueOf('maxTurns', custom('-1'))).toBe('not-integer');
    expect(budgetIssueOf('maxTurns', custom('201'))).toBe('too-large');
    expect(budgetIssueOf('maxSteps', custom('200'))).toBeNull();
    expect(budgetIssueOf('maxSteps', custom('5001'))).toBe('too-large');
  });

  it('turns the stored budget into a draft and back into a request', () => {
    const draft = budgetDraftOf({
      ...{ challengeId: 'c-1', updatedAt: null },
      maxTurns: 5,
      maxSteps: null,
    });
    expect(draft).toEqual({
      maxTurns: { mode: 'custom', value: '5' },
      maxSteps: { mode: 'unlimited', value: '' },
    });
    expect(budgetRequestOf(draft)).toEqual({ maxTurns: 5, maxSteps: null });
    expect(budgetFieldOf(undefined)).toEqual({ mode: 'unlimited', value: '' });
  });
});
