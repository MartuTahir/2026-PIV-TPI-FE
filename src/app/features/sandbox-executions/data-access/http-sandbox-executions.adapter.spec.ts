import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { PaginatedResponse } from '../../../core/models/api-response.model';
import { SandboxExecution } from '../../../core/models/sandbox-execution.model';
import { HttpSandboxExecutionsAdapter } from './http-sandbox-executions.adapter';
import { SandboxExecutionError } from './sandbox-executions.port';

const LIST_URL = '/api/sandbox/admin/executions';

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
    it('asks for one challenge and one page with the query names the Sandbox uses', () => {
      adapter.list({ challengeId: 'c-1', page: 2, pageSize: 10 }).subscribe();

      const req = http.expectOne(r => r.url === LIST_URL);
      expect(req.request.method).toBe('GET');
      expect(req.request.params.get('challenge_id')).toBe('c-1');
      expect(req.request.params.get('page')).toBe('2');
      expect(req.request.params.get('size')).toBe('10');
      expect(req.request.params.has('status')).toBe(false);
      expect(req.request.params.has('from')).toBe(false);
      req.flush({});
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

      const req = http.expectOne(r => r.url === LIST_URL);
      expect(req.request.params.get('status')).toBe('INTERNAL_ERROR');
      expect(req.request.params.get('from')).toBe('2026-10-01');
      expect(req.request.params.get('to')).toBe('2026-10-20');
      expect(req.request.params.get('attempt_id')).toBe('a-1');
      req.flush({});
    });

    it('returns the page as the Sandbox sent it', async () => {
      const page: PaginatedResponse<SandboxExecution> = {
        data: [],
        pagination: { page: 0, pageSize: 10, totalItems: 0, totalPages: 0 },
        success: true,
        timestamp: '2026-10-20T10:00:00Z',
      };
      const result = firstValueFrom(adapter.list({ challengeId: 'c-1', page: 0, pageSize: 10 }));

      http.expectOne(r => r.url === LIST_URL).flush(page);

      expect(await result).toEqual(page);
    });

    it('shows its errors on the screen instead of the global toast', () => {
      adapter
        .list({ challengeId: 'c-1', page: 0, pageSize: 10 })
        .subscribe({ error: () => undefined });

      const req = http.expectOne(r => r.url === LIST_URL);
      expect(req.request.context.get(SKIP_ERROR_TOAST)).toBe(true);
      req.flush(null, { status: 403, statusText: 'Forbidden' });
    });

    it('fails with a SandboxExecutionError', async () => {
      const result = firstValueFrom(adapter.list({ challengeId: 'c-1', page: 0, pageSize: 10 }));

      http.expectOne(r => r.url === LIST_URL).flush(null, { status: 403, statusText: 'Forbidden' });

      await expect(result).rejects.toMatchObject({
        name: 'SandboxExecutionError',
        kind: 'forbidden',
      });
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
