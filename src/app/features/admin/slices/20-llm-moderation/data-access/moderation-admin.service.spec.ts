import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../../../../../core/auth/auth.service';
import { HttpGenericService } from '../../../../../core/http/http-generic.service';
import { provideFakeI18n } from '../../../../../core/i18n/i18n-testing';
import {
  authInterceptor,
  SKIP_ERROR_TOAST,
} from '../../../../../core/interceptors/auth.interceptor';
import {
  caseConverterInterceptor,
  SKIP_CASE_CONVERSION,
} from '../../../../../core/interceptors/case-converter.interceptor';
import { ApiError } from '../../../../../core/models/problem-details.model';
import { ToastService } from '../../../../../core/services/toast.service';
import { TokenStoreService } from '../../../../../core/services/token-store.service';

import { errorCode } from './moderation-errors';
import { ModerationAdminService } from './moderation-admin.service';
import { CASE, CATEGORIES, WIRE_CASE } from './moderation.fixture';
import { CorpusFilter } from './moderation.models';
import { buildPolicyDraft, DEFAULT_CATEGORY_MAP } from './policy-draft';

const BASE = '/api/llm/admin/moderation';

describe('ModerationAdminService', () => {
  let service: ModerationAdminService;
  let http: HttpTestingController;
  let toast: { error: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    toast = { error: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor, caseConverterInterceptor])),
        provideHttpClientTesting(),
        HttpGenericService,
        provideFakeI18n(),
        { provide: AuthService, useValue: { clearLocalSession: vi.fn() } },
        {
          provide: Router,
          useValue: {
            url: '/admin/llm/moderation',
            navigate: vi.fn().mockResolvedValue(true),
            navigateByUrl: vi.fn().mockResolvedValue(true),
          },
        },
        { provide: TokenStoreService, useValue: { patchClaims: vi.fn() } },
        { provide: ToastService, useValue: toast },
      ],
    });
    service = TestBed.inject(ModerationAdminService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function settle(): Promise<void> {
    await TestBed.inject(ApplicationRef).whenStable();
  }

  it('casesResource_sendsOnlyTheFiltersInUse_andSkipsCaseConversionAndToasts', async () => {
    const filter = signal<CorpusFilter>({ dataset: null, category: null, severity: null });
    const cases = TestBed.runInInjectionContext(() =>
      service.casesResource(() => ({ filter: filter(), page: 0, size: 8 })),
    );
    TestBed.tick();

    const first = http.expectOne(`${BASE}/corpus/cases?page=0&size=8`);
    expect(first.request.context.get(SKIP_CASE_CONVERSION)).toBe(true);
    expect(first.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    first.flush({ items: [WIRE_CASE], page: 0, size: 8, total: 160, corpus_version: 4 });
    await settle();
    expect(cases.value()?.items[0]).toEqual(CASE);
    expect(cases.value()?.corpusVersion).toBe(4);

    filter.set({ dataset: 'GOLDEN', category: 'insult', severity: 'MEDIUM' });
    TestBed.tick();
    http
      .expectOne(
        `${BASE}/corpus/cases?page=0&size=8&dataset=GOLDEN&category=insult&severity=MEDIUM`,
      )
      .flush({ items: [], page: 0, size: 8, total: 0, corpus_version: 4 });
  });

  it('suggestionsResource_waitsForTwoLettersOrDigits', () => {
    const query = signal('p ');
    TestBed.runInInjectionContext(() => service.suggestionsResource(query));
    TestBed.tick();
    http.expectNone(() => true);

    query.set('pel');
    TestBed.tick();
    http.expectOne(`${BASE}/corpus/suggestions?q=pel`).flush({ cases: [], categories: [] });
  });

  it('createCase_postsTheSnakeCaseBody', () => {
    service
      .createCase(
        {
          candidate: 'x',
          context: [],
          category: 'insult',
          doubtful: false,
          notes: '',
          reason: 'r',
        },
        'MEDIUM',
      )
      .subscribe();

    const request = http.expectOne(`${BASE}/corpus/cases`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toMatchObject({
      expected_severity: 'MEDIUM',
      expected_block: true,
    });
    request.flush({ case: WIRE_CASE, corpus_version: 5 });
  });

  it('updateCase_isNullWhenNothingChanged_elsePatchesTheCase', () => {
    const draft = {
      candidate: CASE.candidate,
      context: CASE.context,
      category: CASE.category,
      doubtful: false,
      notes: CASE.notes ?? '',
      reason: 'r',
    };
    expect(service.updateCase(CASE, draft, 'MEDIUM')).toBeNull();

    service.updateCase(CASE, { ...draft, doubtful: true }, 'MEDIUM')?.subscribe();
    const request = http.expectOne(`${BASE}/corpus/cases/${CASE.id}`);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ doubtful: true, reason: 'r' });
    request.flush({ case: WIRE_CASE, corpus_version: 6 });
  });

  it('deleteCase_sendsTheReasonInTheBody', () => {
    service.deleteCase(CASE.id, '  ya no aplica ').subscribe();
    const request = http.expectOne(`${BASE}/corpus/cases/${CASE.id}`);
    expect(request.request.method).toBe('DELETE');
    expect(request.request.body).toEqual({ reason: 'ya no aplica' });
    request.flush({ case: WIRE_CASE, corpus_version: 7 });
  });

  it('findCaseByRef_readsPageByPageUntilItFindsTheReference', () => {
    let found: unknown = 'pending';
    service.findCaseByRef('GOLDEN', 'g-150').subscribe(result => (found = result));

    http
      .expectOne(`${BASE}/corpus/cases?page=0&size=100&dataset=GOLDEN`)
      .flush({ items: [WIRE_CASE], page: 0, size: 100, total: 150, corpus_version: 4 });
    http.expectOne(`${BASE}/corpus/cases?page=1&size=100&dataset=GOLDEN`).flush({
      items: [{ ...WIRE_CASE, case_ref: 'g-150', dataset: 'GOLDEN' }],
      page: 1,
      size: 100,
      total: 150,
      corpus_version: 4,
    });

    expect((found as { caseRef: string }).caseRef).toBe('g-150');
  });

  it('findCaseByRef_isNullWhenNoPageHoldsIt', () => {
    let found: unknown = 'pending';
    service.findCaseByRef('GOLDEN', 'g-999').subscribe(result => (found = result));
    http
      .expectOne(`${BASE}/corpus/cases?page=0&size=100&dataset=GOLDEN`)
      .flush({ items: [WIRE_CASE], page: 0, size: 100, total: 1, corpus_version: 4 });
    expect(found).toBeNull();
  });

  it('completeResponses_confirmsTheExactNumberOfCalls', () => {
    service.completeResponses('llama-guard', 106).subscribe();
    const request = http.expectOne(`${BASE}/policy/responses/completions`);
    expect(request.request.body).toEqual({
      provider: 'llama-guard',
      dataset: 'ALL',
      confirmed_calls: 106,
    });
    request.flush({ providers: [] });
  });

  it('createVersion_keepsCategoryAndProviderKeysUntouched', () => {
    const draft = buildPolicyDraft(
      DEFAULT_CATEGORY_MAP,
      { 'omni-moderation': { media: 0.86, alta: 0.9 } },
      CATEGORIES,
      null,
      null,
      'primera',
    );
    service.createVersion(draft).subscribe();

    const request = http.expectOne(`${BASE}/policy/versions`);
    const body = request.request.body as Record<string, Record<string, unknown>>;
    expect(body['category_map']['insult_context']).toBe('INSULT');
    expect(body['thresholds']['omni-moderation']).toEqual({ media: 0.86, alta: 0.9 });
    request.flush({
      version: 1,
      policy_hash: 'h',
      golden_version: 1,
      reason: 'primera',
      created_at: '2026-10-30T08:00:00Z',
    });
  });

  it('activate_sendsTheIdempotencyKey_andSurfacesTheContractCode', () => {
    let failure: unknown;
    service
      .activate(
        { version: 2, expectedActiveVersion: 1, reason: 'r', exceptionReason: null },
        'key-1',
      )
      .subscribe({ error: (error: unknown) => (failure = error) });

    const request = http.expectOne(`${BASE}/policy/activations`);
    expect(request.request.headers.get('Idempotency-Key')).toBe('key-1');
    expect(request.request.body).toEqual({ version: 2, expected_active_version: 1, reason: 'r' });
    request.flush(
      {
        type: 'about:blank',
        title: 'Conflict',
        status: 409,
        code: 'LLM_MODERATION_ACTIVE_VERSION_CHANGED',
      },
      {
        status: 409,
        statusText: 'Conflict',
        headers: { 'Content-Type': 'application/problem+json' },
      },
    );

    expect(failure).toBeInstanceOf(ApiError);
    expect(errorCode(failure)).toBe('LLM_MODERATION_ACTIVE_VERSION_CHANGED');
    // The page explains the failure in context: no generic toast.
    expect(toast.error).not.toHaveBeenCalled();
  });
});
