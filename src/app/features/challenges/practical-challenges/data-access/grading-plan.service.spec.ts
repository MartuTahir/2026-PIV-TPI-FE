import { HttpResourceRequest } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { Observable, firstValueFrom, of } from 'rxjs';

import { HttpGenericService, RequestOptions } from '../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../core/interceptors/auth.interceptor';
import { SKIP_CASE_CONVERSION } from '../../../../core/interceptors/case-converter.interceptor';
import { ApiError, ProblemDetails } from '../../../../core/models/problem-details.model';

import {
  GradingPlanService,
  GradingPlanWriteError,
  gradingPlanEndpoint,
  planPromptApprovalEndpoint,
  planPromptsEndpoint,
} from './grading-plan.service';
import { emptyPlanDocument } from './grading-plan.models';

describe('GradingPlanService', () => {
  const callbacks: (() => string | HttpResourceRequest | undefined)[] = [];
  let reply$: Observable<unknown>;
  let last: { method: string; path: string; body?: unknown; options?: RequestOptions } | undefined;

  const httpStub = {
    resource: (fn: () => string | HttpResourceRequest | undefined): object => {
      callbacks.push(fn);
      return {};
    },
    get: (path: string, options?: RequestOptions): Observable<unknown> => {
      last = { method: 'GET', path, options };
      return reply$;
    },
    put: (path: string, body: unknown, options?: RequestOptions): Observable<unknown> => {
      last = { method: 'PUT', path, body, options };
      return reply$;
    },
  };

  const problem = (status: number, code: string, errors?: ProblemDetails['errors']): ApiError =>
    new ApiError(
      {
        type: 'about:blank',
        title: 't',
        status,
        detail: 'd',
        instance: '',
        requestId: 'r',
        code,
        errors,
      },
      null,
    );

  const failing = (error: unknown): Observable<unknown> =>
    new Observable(subscriber => subscriber.error(error));

  const failureOf = async (source: Observable<unknown>): Promise<GradingPlanWriteError> => {
    try {
      await firstValueFrom(source);
    } catch (error) {
      return error as GradingPlanWriteError;
    }
    throw new Error('expected a failure');
  };

  beforeEach(() => {
    callbacks.length = 0;
    last = undefined;
    reply$ = of({ candidate: null, active: null, pendingPromptItemIds: [] });
    TestBed.configureTestingModule({
      providers: [{ provide: HttpGenericService, useValue: httpStub }],
    });
  });

  const service = (): GradingPlanService => TestBed.inject(GradingPlanService);
  const document = emptyPlanDocument('JAVA');

  it('builds the endpoints of the plan, its prompts and their approval', () => {
    expect(gradingPlanEndpoint('c-1')).toBe('/practical-challenge/challenges/c-1/grading-plan');
    expect(planPromptsEndpoint('c-1', 'v-1')).toBe(
      '/practical-challenge/challenges/c-1/grading-plan/versions/v-1/prompts',
    );
    expect(planPromptApprovalEndpoint('c-1', 'v-1', 'names')).toBe(
      '/practical-challenge/challenges/c-1/grading-plan/versions/v-1/items/names/prompt/approval',
    );
  });

  it('keeps every read disabled until its id or language is given', () => {
    const api = service();
    api.state(() => undefined);
    api.catalog(() => undefined);
    api.presets(() => undefined);
    expect(callbacks.map(callback => callback())).toEqual([undefined, undefined, undefined]);
  });

  it('reads the plan and the catalog of the language without the global toast', () => {
    const api = service();
    api.state(() => 'c-1');
    api.catalog(() => 'JAVA');
    const [plan, catalog] = callbacks.map(callback => callback() as HttpResourceRequest);
    expect(plan.url).toBe('/practical-challenge/challenges/c-1/grading-plan');
    expect(plan.context?.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(catalog.url).toBe('/practical-challenge/criteria-catalog');
    expect(catalog.params).toEqual({ language: 'JAVA' });
  });

  it('saves with the candidate it started from and the whole document', async () => {
    await firstValueFrom(service().save('c-1', 'cand-1', document));
    expect(last?.method).toBe('PUT');
    expect(last?.body).toEqual({ expectedCandidateVersionId: 'cand-1', document });
    await firstValueFrom(service().save('c-1', null, document));
    const body = last?.body as { expectedCandidateVersionId: unknown };
    expect(body.expectedCandidateVersionId).toBeNull();
  });

  it('flags a 409 as a conflict', async () => {
    reply$ = failing(problem(409, 'CONFLICT'));
    const failure = await failureOf(service().save('c-1', 'old', document));
    expect(failure).toBeInstanceOf(GradingPlanWriteError);
    expect(failure.isConflict).toBe(true);
    expect(failure.isSemantic).toBe(false);
  });

  it('keeps the errors[] of a VALIDATION_ERROR with the path of each field', async () => {
    reply$ = failing(
      problem(400, 'VALIDATION_ERROR', [
        { field: 'document.items[0].weight', code: 'VALIDATION_OUT_OF_RANGE', params: {} },
      ]),
    );
    const failure = await failureOf(service().save('c-1', null, document));
    expect(failure.isSemantic).toBe(false);
    expect(failure.issues.map(issue => issue.field)).toEqual(['document.items[0].weight']);
  });

  it('flags the generic rejection of the plan', async () => {
    reply$ = failing(problem(400, 'PRACTICAL_EVALUATION_RUBRIC_INVALID'));
    const failure = await failureOf(service().save('c-1', null, document));
    expect(failure.isSemantic).toBe(true);
    expect(failure.issues).toEqual([]);
  });

  it('reads the prompts without converting their JSON and keeps it as text', async () => {
    reply$ = of([
      {
        plan_version_id: 'v-1',
        item_id: 'names',
        prompt: {
          rubric_version_id: 'r-1',
          prompt_template_version: 'practical-grading-v2',
          preview_sha256: 'abc',
          system_instructions: 'Grade',
          input_json: { snake_key: 1 },
          output_schema_json: '{"type":"object"}',
          approval_status: 'PENDING',
          approved_by: null,
          approved_at: null,
        },
      },
    ]);
    const [entry] = await firstValueFrom(service().prompts('c-1', 'v-1'));
    expect(last?.options?.context?.get(SKIP_CASE_CONVERSION)).toBe(true);
    expect(entry.itemId).toBe('names');
    expect(entry.prompt.previewSha256).toBe('abc');
    expect(entry.prompt.inputJson).toContain('snake_key');
    expect(entry.prompt.outputSchemaJson).toBe('{"type":"object"}');
  });

  it('approves the exact prompt that was reviewed', async () => {
    reply$ = of({ planVersionId: 'v-1', itemId: 'names' });
    await firstValueFrom(
      service().approvePrompt('c-1', 'v-1', 'names', {
        rubricVersionId: 'r-1',
        previewSha256: 'abc',
      }),
    );
    expect(last?.path).toBe(planPromptApprovalEndpoint('c-1', 'v-1', 'names'));
    expect(last?.body).toEqual({ rubricVersionId: 'r-1', previewSha256: 'abc' });
  });
});
