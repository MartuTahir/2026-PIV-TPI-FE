import {
  HttpContext,
  HttpErrorResponse,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { caseConverterInterceptor } from '../../../core/interceptors/case-converter.interceptor';
import {
  Challenge,
  ChallengeQueryFilters,
  ChallengeResponse,
  ChallengeSummary,
  ChallengeVersion,
  CreateChallengeRequest,
  StartAttemptRequest,
  StartAttemptResponse,
  UpdateChallengeRequest,
} from '../types/challenge-response';
import { ChallengesService } from './challenges.service';

describe('ChallengesService · wire format through caseConverterInterceptor', () => {
  let service: ChallengesService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([caseConverterInterceptor])),
        provideHttpClientTesting(),
        HttpGenericService,
        ChallengesService,
      ],
    });

    service = TestBed.inject(ChallengesService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('keeps publication errors inline when the page owns their feedback', () => {
    const context = new HttpContext().set(SKIP_ERROR_TOAST, true);
    service
      .updateChallengeStatus('c1', 'PUBLISHED', undefined, { context })
      .subscribe({ error: () => undefined });
    const request = httpTesting.expectOne('/api/engine-challenge/challenges/c1/estado');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({}, { status: 403, statusText: 'Forbidden' });
  });

  it('passes the page error context to a library query', () => {
    const context = new HttpContext().set(SKIP_ERROR_TOAST, true);
    TestBed.runInInjectionContext(() => service.getChallengesResource(undefined, context));
    TestBed.tick();
    const request = httpTesting.expectOne('/api/engine-challenge/challenges');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({ content: [], page: 0, size: 5, totalElements: 0, totalPages: 0 });
  });

  it('reads the staff challenge preview without opening an attempt', async () => {
    const resource = TestBed.runInInjectionContext(() =>
      service.getChallengePreviewResource(() => 'c1'),
    );
    TestBed.tick();

    const request = httpTesting.expectOne('/api/engine-challenge/challenges/c1/preview');
    expect(request.request.method).toBe('GET');
    expect(request.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    request.flush({
      challenge_id: 'c1',
      title: 'Algoritmos',
      description: 'Consigna',
      type: 'THEORETICAL',
      difficulty: 'BASIC',
      status: 'PUBLISHED',
      current_version: 2,
      content_reference: null,
      due_date: null,
      approval_threshold: 60,
      mandatory: true,
      retries: 1,
      settings: { max_score: 100 },
      theoretical_content: null,
    });
    await Promise.resolve();
    TestBed.tick();
    await Promise.resolve();
    TestBed.tick();

    expect(resource.value()?.title).toBe('Algoritmos');
    expect(resource.value()?.currentVersion).toBe(2);
    expect(resource.value()?.theoreticalContent).toBeNull();
  });

  it('sends createChallenge in snake_case and reads the snake_case response in camelCase', () => {
    let result: Challenge | undefined;
    const payload: CreateChallengeRequest = {
      title: 'Desafío de Algoritmos',
      description: 'Resolver ejercicios de ordenamiento',
      type: 'PRACTICAL',
      difficulty: 'MEDIUM',
      retries: 2,
      approvalThreshold: 70,
      dueDate: '2099-12-31T23:59',
    };

    service.createChallenge(payload).subscribe(res => (result = res));

    const req = httpTesting.expectOne('/api/engine-challenge/challenges');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      title: 'Desafío de Algoritmos',
      description: 'Resolver ejercicios de ordenamiento',
      type: 'PRACTICAL',
      difficulty: 'MEDIUM',
      retries: 2,
      approval_threshold: 70,
      due_date: '2099-12-31T23:59',
    });

    req.flush({
      id: 'chal-001',
      author_id: 'author-001',
      type: 'PRACTICAL',
      status: 'DRAFT',
      incomplete: false,
      current_version: 1,
      title: 'Desafío de Algoritmos',
      description: 'Resolver ejercicios de ordenamiento',
      difficulty: 'MEDIUM',
      mandatory: true,
      retries: 2,
      approval_threshold: 70,
      created_at: '2026-09-27T12:00:00Z',
    });

    expect(result).toEqual({
      id: 'chal-001',
      authorId: 'author-001',
      type: 'PRACTICAL',
      status: 'DRAFT',
      incomplete: false,
      currentVersion: 1,
      title: 'Desafío de Algoritmos',
      description: 'Resolver ejercicios de ordenamiento',
      difficulty: 'MEDIUM',
      mandatory: true,
      retries: 2,
      approvalThreshold: 70,
      createdAt: '2026-09-27T12:00:00Z',
    });
  });

  it('sends startAttempt in snake_case and parses snake_case response in camelCase', () => {
    let result: StartAttemptResponse | undefined;
    const payload: StartAttemptRequest = {
      courseId: 'course-1',
      nodeId: 'node-1',
      attemptType: 'NORMAL',
    };

    service.startAttempt('chal-001', payload).subscribe(res => (result = res));

    const req = httpTesting.expectOne('/api/engine-challenge/challenges/chal-001/intentos');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      course_id: 'course-1',
      node_id: 'node-1',
      attempt_type: 'NORMAL',
    });

    req.flush({
      attempt_id: 'att-999',
      challenge_id: 'chal-001',
      status: 'IN_PROGRESS',
    });

    expect(result).toEqual({
      attemptId: 'att-999',
      challengeId: 'chal-001',
      status: 'IN_PROGRESS',
    });
  });

  it('sends updateChallenge in snake_case and receives updated challenge in camelCase', () => {
    let result: Challenge | undefined;
    const payload: UpdateChallengeRequest = {
      title: 'Updated Challenge',
      description: 'Updated Desc',
      difficulty: 'ADVANCED',
      retries: 3,
      approvalThreshold: 85,
      baseVersion: 1,
    };

    service.updateChallenge('chal-001', payload).subscribe(res => (result = res));

    const req = httpTesting.expectOne('/api/engine-challenge/challenges/chal-001');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({
      title: 'Updated Challenge',
      description: 'Updated Desc',
      difficulty: 'ADVANCED',
      retries: 3,
      approval_threshold: 85,
      base_version: 1,
    });

    req.flush({
      id: 'chal-001',
      author_id: 'author-001',
      type: 'PRACTICAL',
      status: 'DRAFT',
      incomplete: false,
      current_version: 2,
      title: 'Updated Challenge',
      description: 'Updated Desc',
      difficulty: 'ADVANCED',
      retries: 3,
      approval_threshold: 85,
      created_at: '2026-09-27T12:00:00Z',
    });

    expect(result?.currentVersion).toBe(2);
    expect(result?.approvalThreshold).toBe(85);
    expect(result?.authorId).toBe('author-001');
  });

  it('forwards the request options of create and update, e.g. to skip the global toast', () => {
    const options = { context: new HttpContext().set(SKIP_ERROR_TOAST, true) };
    const definition = {
      title: 'Desafío',
      description: '',
      difficulty: 'MEDIUM' as const,
      retries: 2,
      approvalThreshold: 70,
      dueDate: '2099-12-31T23:59',
    };

    service.createChallenge({ ...definition, type: 'PRACTICAL' }, options).subscribe();
    service.updateChallenge('chal-001', { ...definition, baseVersion: 1 }, options).subscribe();

    const created = httpTesting.expectOne('/api/engine-challenge/challenges');
    const updated = httpTesting.expectOne('/api/engine-challenge/challenges/chal-001');
    expect(created.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    expect(updated.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    created.flush({});
    updated.flush({});
  });

  it('updates challenge status to ARCHIVED via PATCH /engine-challenge/challenges/{id}/estado', () => {
    let result: Challenge | undefined;

    service.updateChallengeStatus('chal-001', 'ARCHIVED').subscribe(res => (result = res));

    const req = httpTesting.expectOne('/api/engine-challenge/challenges/chal-001/estado');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ status: 'ARCHIVED' });
    expect(req.request.context.get(SKIP_ERROR_TOAST)).toBe(true);

    req.flush({
      id: 'chal-001',
      author_id: 'author-001',
      type: 'PRACTICAL',
      status: 'ARCHIVED',
      incomplete: false,
      current_version: 1,
      title: 'Test Challenge',
      description: 'Desc',
      difficulty: 'MEDIUM',
      retries: 2,
      approval_threshold: 70,
      created_at: '2026-09-27T12:00:00Z',
    });

    expect(result?.status).toBe('ARCHIVED');
    expect(result?.authorId).toBe('author-001');
  });

  it('reads the lightweight summary of any challenge in camelCase', () => {
    let result: ChallengeSummary | undefined;

    service.getChallengeSummary('chal-001').subscribe(res => (result = res));

    const req = httpTesting.expectOne('/api/engine-challenge/challenges/chal-001/summary');
    expect(req.request.method).toBe('GET');
    req.flush({
      challenge_id: 'chal-001',
      title: 'Búsqueda binaria',
      type: 'PRACTICAL',
      status: 'ARCHIVED',
      difficulty: 'MEDIUM',
      current_version: 3,
      retries: 2,
      time_limit_minutes: 45,
      mandatory: true,
    });

    expect(result).toEqual({
      challengeId: 'chal-001',
      title: 'Búsqueda binaria',
      type: 'PRACTICAL',
      status: 'ARCHIVED',
      difficulty: 'MEDIUM',
      currentVersion: 3,
      retries: 2,
      timeLimitMinutes: 45,
      mandatory: true,
    });
  });

  it('passes the request options of the summary through, so the caller can silence the toast', () => {
    service
      .getChallengeSummary('chal-002', { context: new HttpContext().set(SKIP_ERROR_TOAST, true) })
      .subscribe();

    const req = httpTesting.expectOne('/api/engine-challenge/challenges/chal-002/summary');
    expect(req.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
    req.flush({ challenge_id: 'chal-002' });
  });

  it('retrieves challenge versions in camelCase from snake_case wire response', () => {
    let result: ChallengeVersion[] | undefined;

    service.getChallengeVersions('chal-001').subscribe(res => (result = res));

    const req = httpTesting.expectOne('/api/engine-challenge/challenges/chal-001/versiones');
    expect(req.request.method).toBe('GET');

    req.flush([
      {
        id: 'ver-001',
        version_number: 1,
        title: 'Initial Title',
        description: 'Initial Desc',
        difficulty: 'BASIC',
        mandatory: true,
        retries: 1,
        approval_threshold: 60,
        content_reference: 'ref-001',
        changed_fields: ['TITLE'],
        created_by: 'author-001',
        created_at: '2026-09-27T12:00:00Z',
      },
    ]);

    expect(result).toEqual([
      {
        id: 'ver-001',
        versionNumber: 1,
        title: 'Initial Title',
        description: 'Initial Desc',
        difficulty: 'BASIC',
        mandatory: true,
        retries: 1,
        approvalThreshold: 60,
        contentReference: 'ref-001',
        changedFields: ['TITLE'],
        createdBy: 'author-001',
        createdAt: '2026-09-27T12:00:00Z',
      },
    ]);
  });

  it('retrieves paginated challenges and converts pagination and content to camelCase', () => {
    let result: ChallengeResponse | undefined;

    service
      .getOwnChallenges({ page: 0, size: 5, status: 'PUBLISHED' })
      .subscribe(res => (result = res));

    const req = httpTesting.expectOne(
      '/api/engine-challenge/challenges?page=0&size=5&status=PUBLISHED',
    );
    expect(req.request.method).toBe('GET');

    req.flush({
      content: [
        {
          id: 'chal-001',
          author_id: 'author-001',
          type: 'PRACTICAL',
          status: 'PUBLISHED',
          incomplete: false,
          current_version: 1,
          title: 'Paginated Challenge',
          description: 'Desc',
          difficulty: 'BASIC',
          mandatory: true,
          retries: 2,
          approval_threshold: 70,
          created_at: '2026-09-27T12:00:00Z',
        },
      ],
      page: 0,
      size: 5,
      total_elements: 1,
      total_pages: 1,
    });

    expect(result?.totalElements).toBe(1);
    expect(result?.totalPages).toBe(1);
    expect(result?.content[0].authorId).toBe('author-001');
    expect(result?.content[0].approvalThreshold).toBe(70);
  });

  describe('catalog refinements on the query string', () => {
    const listUrl = '/api/engine-challenge/challenges';

    function listRequest(): TestRequest {
      return httpTesting.expectOne(req => req.url === listUrl);
    }

    it('sends the trimmed search, mandatory-only and hasContent=false as query parameters', () => {
      service
        .getOwnChallenges({ search: '  recursion  ', mandatoryOnly: true, hasContent: false })
        .subscribe();

      const params = listRequest().request.params;
      expect(params.get('search')).toBe('recursion');
      expect(params.get('mandatoryOnly')).toBe('true');
      expect(params.get('hasContent')).toBe('false');
    });

    it('serializes hasContent=true', () => {
      service.getOwnChallenges({ hasContent: true }).subscribe();

      expect(listRequest().request.params.get('hasContent')).toBe('true');
    });

    it('omits every refinement that restricts nothing', () => {
      service
        .getOwnChallenges({
          search: '   ',
          mandatoryOnly: false,
          hasContent: undefined,
          status: 'ALL',
          type: 'ALL',
          difficulty: 'ALL',
        })
        .subscribe();

      const params = listRequest().request.params;
      expect(params.keys()).toEqual([]);
    });

    it('keeps the camelCase parameter names: the case converter only rewrites bodies', () => {
      service
        .getOwnChallenges({
          search: 'x',
          mandatoryOnly: true,
          hasContent: true,
          includeArchived: true,
        })
        .subscribe();

      const keys = listRequest().request.params.keys();
      for (const name of ['search', 'mandatoryOnly', 'hasContent', 'includeArchived']) {
        expect(keys).toContain(name);
      }
      expect(keys.some(key => key.includes('_'))).toBe(false);
    });

    it('encodes reserved characters of the search instead of splitting the query', () => {
      service.getOwnChallenges({ search: '100% & ñ=1' }).subscribe();

      const req = listRequest();
      expect(req.request.params.get('search')).toBe('100% & ñ=1');
      expect(req.request.urlWithParams).not.toContain('& ñ');
      expect(req.request.urlWithParams.split('&').length).toBe(1);
    });

    async function settleResource(): Promise<void> {
      await Promise.resolve();
      TestBed.tick();
      await Promise.resolve();
      TestBed.tick();
    }

    it('keeps a 100-item resource request paginated', async () => {
      const resource = TestBed.runInInjectionContext(() =>
        service.getChallengesResource(() => ({ page: 2, size: 100 })),
      );
      TestBed.tick();
      const req = listRequest();
      expect(req.request.params.get('page')).toBe('2');
      req.flush({ content: [], page: 2, size: 100, totalElements: 350, totalPages: 4 });
      await settleResource();
      expect(resource.value()?.page).toBe(2);
    });

    it('aggregates catalog search pages and resets them when filters change', async () => {
      const status = signal('DRAFT');
      const resource = TestBed.runInInjectionContext(() =>
        service.getCatalogResource(
          () => ({ size: 100, status: status() }),
          () => true,
        ),
      );
      TestBed.tick();
      listRequest().flush({
        content: [{ id: 'first' }],
        page: 0,
        size: 100,
        totalElements: 2,
        totalPages: 2,
      });
      await settleResource();
      expect(resource.isLoading()).toBe(true);
      expect(resource.value()).toBeUndefined();
      const second = listRequest();
      expect(second.request.params.get('page')).toBe('1');
      second.flush({
        content: [{ id: 'second' }],
        page: 1,
        size: 100,
        totalElements: 2,
        totalPages: 2,
      });
      await settleResource();
      expect(resource.isLoading()).toBe(false);
      expect(resource.value()?.content.map(challenge => challenge.id)).toEqual(['first', 'second']);

      resource.reload();
      TestBed.tick();
      const reloaded = listRequest();
      expect(reloaded.request.params.get('page')).toBe('0');
      reloaded.flush({
        content: [{ id: 'reloaded' }],
        page: 0,
        size: 100,
        totalElements: 1,
        totalPages: 1,
      });
      await settleResource();
      expect(resource.value()?.content.map(challenge => challenge.id)).toEqual(['reloaded']);

      status.set('PUBLISHED');
      TestBed.tick();
      const next = listRequest();
      expect(next.request.params.get('page')).toBe('0');
      expect(next.request.params.get('status')).toBe('PUBLISHED');
      next.flush({
        content: [{ id: 'published' }],
        page: 0,
        size: 100,
        totalElements: 1,
        totalPages: 1,
      });
      await settleResource();
      expect(resource.value()?.content.map(challenge => challenge.id)).toEqual(['published']);
    });

    it('aggregates every page when loadAll turns on, and returns to single-page mode when cleared', async () => {
      const loadAll = signal(false);
      const resource = TestBed.runInInjectionContext(() =>
        service.getCatalogResource(
          (): ChallengeQueryFilters =>
            loadAll()
              ? { page: 0, size: 100, status: 'DRAFT' }
              : { page: 0, size: 5, status: 'DRAFT' },
          () => loadAll(),
        ),
      );

      // Single-page mode: the catalog loads one narrow page.
      TestBed.tick();
      listRequest().flush({
        content: [{ id: 'narrow-1' }],
        page: 0,
        size: 5,
        totalElements: 6,
        totalPages: 2,
      });
      await settleResource();
      expect(resource.value()?.content.map(challenge => challenge.id)).toEqual(['narrow-1']);

      // The teacher starts a title search: loadAll turns on and fetches all pages.
      loadAll.set(true);
      TestBed.tick();
      const widePage0 = listRequest();
      expect(widePage0.request.params.get('size')).toBe('100');
      widePage0.flush({
        content: [{ id: 'wide-1' }],
        page: 0,
        size: 100,
        totalElements: 2,
        totalPages: 2,
      });
      await settleResource();
      expect(resource.isLoading()).toBe(true);

      const widePage1 = listRequest();
      expect(widePage1.request.params.get('page')).toBe('1');
      widePage1.flush({
        content: [{ id: 'wide-2' }],
        page: 1,
        size: 100,
        totalElements: 2,
        totalPages: 2,
      });
      await settleResource();

      expect(resource.isLoading()).toBe(false);
      expect(resource.value()?.content.map(challenge => challenge.id)).toEqual([
        'wide-1',
        'wide-2',
      ]);

      // Clearing the search turns loadAll off: it immediately resets aggregation and requests single-page.
      loadAll.set(false);
      TestBed.tick();
      const narrowReset = listRequest();
      expect(narrowReset.request.params.get('size')).toBe('5');
      expect(narrowReset.request.params.get('page')).toBe('0');
      narrowReset.flush({
        content: [{ id: 'narrow-cleared' }],
        page: 0,
        size: 5,
        totalElements: 1,
        totalPages: 1,
      });
      await settleResource();

      expect(resource.isLoading()).toBe(false);
      expect(resource.value()?.size).toBe(5);
      expect(resource.value()?.content.map(challenge => challenge.id)).toEqual(['narrow-cleared']);
    });

    it('does not expose partial search results when a later page fails', async () => {
      const resource = TestBed.runInInjectionContext(() =>
        service.getCatalogResource(
          () => ({ size: 100 }),
          () => true,
        ),
      );
      TestBed.tick();
      listRequest().flush({
        content: [{ id: 'first' }],
        page: 0,
        size: 100,
        totalElements: 2,
        totalPages: 2,
      });
      await settleResource();
      listRequest().flush({}, { status: 500, statusText: 'Server error' });
      await settleResource();
      expect(resource.error()).toBeTruthy();
      expect(resource.isLoading()).toBe(false);
      expect(resource.value()).toBeUndefined();
    });

    it('sends the refinements of the reactive resource too', () => {
      let calls = 0;
      TestBed.runInInjectionContext(() => {
        service.getChallengesResource(() => {
          calls++;
          return { page: 0, size: 5, search: 'arboles', mandatoryOnly: true, hasContent: true };
        });
      });
      TestBed.tick();

      expect(calls).toBeGreaterThan(0);
      const req = listRequest();
      expect(req.request.params.get('search')).toBe('arboles');
      expect(req.request.params.get('mandatoryOnly')).toBe('true');
      expect(req.request.params.get('hasContent')).toBe('true');
    });
  });

  // The shared caseConverterInterceptor converts problem+json error bodies too:
  // the engine's snake_case wire keys arrive as camelCase.
  it('converts snake_case problem+json error bodies to camelCase', () => {
    let failure: HttpErrorResponse | undefined;

    service
      .createChallenge({
        title: 'Fail',
        description: 'Desc',
        type: 'PRACTICAL',
        difficulty: 'BASIC',
        retries: 1,
        approvalThreshold: 50,
        dueDate: '2099-12-31T23:59',
      })
      .subscribe({
        error: (err: HttpErrorResponse) => (failure = err),
      });

    const req = httpTesting.expectOne('/api/engine-challenge/challenges');
    req.flush(
      {
        type: 'https://tpi.utn.frc/errors/validation-error',
        title: 'Bad Request',
        status: 400,
        detail: 'Invalid challenge data',
        request_id: 'req-999',
        violations: [
          {
            field: 'approval_threshold',
            message: 'approval_threshold must be greater than or equal to 60',
            rejected_value: '50',
          },
        ],
      },
      { status: 400, statusText: 'Bad Request' },
    );

    expect(failure?.status).toBe(400);
    expect(failure?.error).toEqual({
      type: 'https://tpi.utn.frc/errors/validation-error',
      title: 'Bad Request',
      status: 400,
      detail: 'Invalid challenge data',
      requestId: 'req-999',
      violations: [
        {
          field: 'approval_threshold',
          message: 'approval_threshold must be greater than or equal to 60',
          rejectedValue: '50',
        },
      ],
    });
  });
});
