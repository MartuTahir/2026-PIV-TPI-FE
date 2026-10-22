import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { buildTestsScope } from '../../challenges/practical-challenges/auto-grading/data-access/execution-target/execution-target.models';
import { challengeEndpoint } from '../../challenges/practical-challenges/data-access/practical-challenges.service';
import { HttpSandboxExecutionsAdapter } from './http-sandbox-executions.adapter';
import { SandboxExecutionError } from './sandbox-executions.port';

const LIST_URL = '/api/sandbox/admin/executions';
const REPOSITORY_URL = 'https://github.com/utn-tpi/challenge-tests';
const EMPTY_PAGE = { items: [], page: 0, size: 10, totalElements: 0, totalPages: 0 };

describe('HttpSandboxExecutionsAdapter', () => {
  let adapter: HttpSandboxExecutionsAdapter;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [HttpSandboxExecutionsAdapter, provideHttpClient(), provideHttpClientTesting()],
    });
    adapter = TestBed.inject(HttpSandboxExecutionsAdapter);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('is not simulated', () => {
    expect(adapter.isSimulated).toBe(false);
  });

  describe('list', () => {
    const challengeUrl = `/api${challengeEndpoint('c-1')}`;
    const scope = buildTestsScope(REPOSITORY_URL);

    /** Answers the lookup of the challenge, which comes before the list. */
    function answerChallenge(repositoryUrl: string | null = REPOSITORY_URL): void {
      http.expectOne(challengeUrl).flush({ repositoryUrl });
    }

    it('reads the tests repository of the challenge before asking for the list', () => {
      adapter.list({ challengeId: 'c-1', page: 0, pageSize: 10 }).subscribe();

      answerChallenge();

      const req = http.expectOne(r => r.url === LIST_URL);
      expect(req.request.method).toBe('GET');
      req.flush(EMPTY_PAGE);
    });

    it('asks with the repository and path of the tests and zero-based paging', () => {
      adapter.list({ challengeId: 'c-1', page: 2, pageSize: 10 }).subscribe();
      answerChallenge();

      const req = http.expectOne(r => r.url === LIST_URL);
      expect(req.request.params.get('tests_repo')).toBe(scope?.testsRepo);
      expect(req.request.params.get('tests_path')).toBe(scope?.testsPath);
      expect(req.request.params.has('challenge_id')).toBe(false);
      expect(req.request.params.get('page')).toBe('2');
      expect(req.request.params.get('size')).toBe('10');
      expect(req.request.params.has('status')).toBe(false);
      expect(req.request.params.has('from')).toBe(false);
      req.flush(EMPTY_PAGE);
    });

    it('sends only the filters that are set', () => {
      adapter
        .list({
          challengeId: 'c-1',
          status: 'INTERNAL_ERROR',
          from: '2026-10-01',
          to: '2026-10-20',
          attemptId: 'a-1',
          page: 0,
          pageSize: 10,
        })
        .subscribe();
      answerChallenge();

      const req = http.expectOne(r => r.url === LIST_URL);
      expect(req.request.params.get('status')).toBe('INTERNAL_ERROR');
      expect(req.request.params.get('from')).toBe('2026-10-01');
      expect(req.request.params.get('to')).toBe('2026-10-20');
      expect(req.request.params.get('attempt_id')).toBe('a-1');
      req.flush(EMPTY_PAGE);
    });

    it('maps the rows of the Sandbox to the model of the screen', async () => {
      const result = firstValueFrom(adapter.list({ challengeId: 'c-1', page: 0, pageSize: 10 }));
      answerChallenge();

      http
        .expectOne(r => r.url === LIST_URL)
        .flush({
          items: [
            {
              executionId: 'exec-1',
              attemptId: 'att-1',
              status: 'INTERNAL_ERROR',
              createdAt: '2026-10-20T10:00:00Z',
              completedAt: '2026-10-20T10:00:30Z',
              durationMs: 30000,
              errorCause: 'INFRA_FAILED',
              regradeCount: 2,
              rerunnable: true,
            },
            {
              executionId: 'exec-2',
              attemptId: 'att-2',
              status: 'QUEUED',
              createdAt: '2026-10-20T11:00:00Z',
              completedAt: null,
              durationMs: null,
              errorCause: null,
              regradeCount: 0,
              rerunnable: false,
            },
          ],
          page: 0,
          size: 10,
          totalElements: 2,
          totalPages: 1,
        });

      const page = await result;
      expect(page.totalElements).toBe(2);
      expect(page.items[0]).toEqual({
        id: 'exec-1',
        attemptId: 'att-1',
        challengeId: 'c-1',
        status: 'INTERNAL_ERROR',
        queuedAt: '2026-10-20T10:00:00Z',
        finishedAt: '2026-10-20T10:00:30Z',
        errorCause: 'INFRA_FAILED',
        regradeCount: 2,
        regradable: true,
      });
      expect(page.items[1]).toMatchObject({ id: 'exec-2', finishedAt: null, regradable: false });
    });

    it('answers an empty page, without asking the Sandbox, when the challenge has no tests repository', async () => {
      const result = firstValueFrom(adapter.list({ challengeId: 'c-1', page: 1, pageSize: 10 }));

      answerChallenge(null);

      expect(await result).toEqual({
        items: [],
        page: 1,
        size: 10,
        totalElements: 0,
        totalPages: 0,
      });
    });

    it('shows its errors on the screen instead of the global toast', () => {
      adapter
        .list({ challengeId: 'c-1', page: 0, pageSize: 10 })
        .subscribe({ error: () => undefined });
      answerChallenge();

      const req = http.expectOne(r => r.url === LIST_URL);
      expect(req.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
      req.flush(null, { status: 403, statusText: 'Forbidden' });
    });

    it('fails with a SandboxExecutionError', async () => {
      const result = firstValueFrom(adapter.list({ challengeId: 'c-1', page: 0, pageSize: 10 }));
      answerChallenge();

      http.expectOne(r => r.url === LIST_URL).flush(null, { status: 403, statusText: 'Forbidden' });

      await expect(result).rejects.toMatchObject({
        name: 'SandboxExecutionError',
        kind: 'forbidden',
      });
      await expect(result).rejects.toBeInstanceOf(SandboxExecutionError);
    });

    it('fails with a SandboxExecutionError when the challenge cannot be read', async () => {
      const result = firstValueFrom(adapter.list({ challengeId: 'c-1', page: 0, pageSize: 10 }));

      http.expectOne(challengeUrl).flush(null, { status: 404, statusText: 'Not Found' });

      await expect(result).rejects.toBeInstanceOf(SandboxExecutionError);
    });
  });

  describe('regrade', () => {
    it('posts the regrade with the Idempotency-Key header', async () => {
      const result = firstValueFrom(adapter.regrade('exec-1', 'key-1'));

      const req = http.expectOne(`${LIST_URL}/exec-1/regrade`);
      expect(req.request.method).toBe('POST');
      expect(req.request.headers.get('Idempotency-Key')).toBe('key-1');
      expect(req.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
      req.flush(
        { executionId: 'exec-1', status: 'QUEUED' },
        { status: 202, statusText: 'Accepted' },
      );

      expect(await result).toEqual({ executionId: 'exec-1', status: 'QUEUED' });
    });

    it('encodes the execution id in the path', () => {
      adapter.regrade('a/b', 'key-1').subscribe();

      http.expectOne(`${LIST_URL}/a%2Fb/regrade`).flush({});
    });

    it('reads the time to wait of a full queue from Retry-After', async () => {
      const result = firstValueFrom(adapter.regrade('exec-1', 'key-1'));

      http.expectOne(`${LIST_URL}/exec-1/regrade`).flush(null, {
        status: 429,
        statusText: 'Too Many Requests',
        headers: { 'Retry-After': '45' },
      });

      await expect(result).rejects.toMatchObject({ kind: 'queueFull', retryAfterSeconds: 45 });
    });

    it('tells the two conflicts apart', async () => {
      const result = firstValueFrom(adapter.regrade('exec-1', 'key-1'));

      http
        .expectOne(`${LIST_URL}/exec-1/regrade`)
        .flush(
          { code: 'SANDBOX_EXECUTION_NOT_REGRADABLE' },
          { status: 409, statusText: 'Conflict' },
        );

      await expect(result).rejects.toMatchObject({ kind: 'notRegradable' });
    });
  });

  describe('statistics', () => {
    it('asks for the challenge by the repository and path of its tests', async () => {
      const result = firstValueFrom(
        adapter.statistics({ testsRepo: 'owner/repo', testsPath: 'tests' }),
      );

      const req = http.expectOne(r => r.url === '/api/sandbox/grading/challenges/statistics');
      expect(req.request.method).toBe('GET');
      expect(req.request.params.get('tests_repo')).toBe('owner/repo');
      expect(req.request.params.get('tests_path')).toBe('tests');
      expect(req.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
      req.flush({ gradedSubmissions: 25, approvalRate: 0.72 });

      expect(await result).toMatchObject({ gradedSubmissions: 25, approvalRate: 0.72 });
    });
  });
});
