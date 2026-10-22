import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';

import { PaginatedResponse } from '../../../core/models/api-response.model';
import {
  SandboxExecution,
  SandboxExecutionQuery,
} from '../../../core/models/sandbox-execution.model';
import {
  InMemorySandboxExecutionsAdapter,
  IN_MEMORY_LATENCY_MS,
} from './in-memory-sandbox-executions.adapter';
import { QUEUE_FULL_EXECUTION_ID } from './mocks/sandbox-executions.seed';
import { SandboxExecutionError } from './sandbox-executions.port';

const CHALLENGE = 'challenge-1';

function query(overrides: Partial<SandboxExecutionQuery> = {}): SandboxExecutionQuery {
  return { challengeId: CHALLENGE, page: 0, pageSize: 100, ...overrides };
}

describe('InMemorySandboxExecutionsAdapter', () => {
  let adapter: InMemorySandboxExecutionsAdapter;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [InMemorySandboxExecutionsAdapter, { provide: IN_MEMORY_LATENCY_MS, useValue: 0 }],
    });
    adapter = TestBed.inject(InMemorySandboxExecutionsAdapter);
  });

  async function list(
    overrides: Partial<SandboxExecutionQuery> = {},
  ): Promise<PaginatedResponse<SandboxExecution>> {
    return firstValueFrom(adapter.list(query(overrides)));
  }

  async function firstRegradable(): Promise<SandboxExecution> {
    const rows = (await list({ status: 'INTERNAL_ERROR' })).data;
    const row = rows.find(r => r.regradable && r.id !== QUEUE_FULL_EXECUTION_ID);
    if (!row) throw new Error('the sample data must hold a regradable INTERNAL_ERROR row');
    return row;
  }

  async function failureOf(promise: Promise<unknown>): Promise<SandboxExecutionError> {
    try {
      await promise;
    } catch (error) {
      expect(error).toBeInstanceOf(SandboxExecutionError);
      return error as SandboxExecutionError;
    }
    throw new Error('expected the call to fail');
  }

  it('says its data is simulated so the page can warn about it', () => {
    expect(adapter.isSimulated).toBe(true);
  });

  describe('list', () => {
    it('returns the rows of the requested challenge, newest first', async () => {
      const { data } = await list();

      expect(data.length).toBeGreaterThan(10);
      expect(data.every(row => row.challengeId === CHALLENGE)).toBe(true);
      const queued = data.map(row => Date.parse(row.queuedAt));
      expect(queued).toEqual([...queued].sort((a, b) => b - a));
    });

    it('paginates on the server side and reports the total', async () => {
      const all = await list();
      const second = await list({ page: 1, pageSize: 5 });

      expect(second.data).toHaveLength(5);
      expect(second.data.map(row => row.id)).toEqual(all.data.slice(5, 10).map(row => row.id));
      expect(second.pagination).toMatchObject({
        page: 1,
        pageSize: 5,
        totalItems: all.data.length,
        totalPages: Math.ceil(all.data.length / 5),
      });
    });

    it('filters by status', async () => {
      const { data } = await list({ status: 'TIMEOUT' });

      expect(data.length).toBeGreaterThan(0);
      expect(data.every(row => row.status === 'TIMEOUT')).toBe(true);
    });

    it('filters by the day range, both ends included', async () => {
      const all = (await list()).data;
      const day = all[0].queuedAt.slice(0, 10);

      const { data } = await list({ from: day, to: day });

      expect(data.length).toBeGreaterThan(0);
      expect(data.every(row => row.queuedAt.startsWith(day))).toBe(true);
      expect(data.length).toBeLessThan(all.length);
    });

    it('filters by attempt', async () => {
      const attemptId = (await list()).data[0].attemptId;

      const { data } = await list({ attemptId });

      expect(data.length).toBeGreaterThan(0);
      expect(data.every(row => row.attemptId === attemptId)).toBe(true);
    });

    it('gives a finished execution a finish time and a failed one its cause', async () => {
      const { data } = await list();

      for (const row of data) {
        const finished = row.status !== 'QUEUED' && row.status !== 'RUNNING';
        expect(row.finishedAt !== null).toBe(finished);
        expect(row.errorCause !== null).toBe(row.status === 'INTERNAL_ERROR');
      }
    });
  });

  describe('regrade', () => {
    it('queues the execution again and counts the run', async () => {
      const row = await firstRegradable();

      const accepted = await firstValueFrom(adapter.regrade(row.id, 'key-1'));

      expect(accepted).toEqual({ executionId: row.id, status: 'QUEUED' });
      const after = (await list()).data.find(r => r.id === row.id)!;
      expect(after).toMatchObject({
        status: 'QUEUED',
        finishedAt: null,
        errorCause: null,
        regradeCount: row.regradeCount + 1,
        regradable: false,
      });
    });

    it('answers a replay of the same key and execution without a second run', async () => {
      const row = await firstRegradable();
      await firstValueFrom(adapter.regrade(row.id, 'key-1'));

      const replay = await firstValueFrom(adapter.regrade(row.id, 'key-1'));

      expect(replay.executionId).toBe(row.id);
      const after = (await list()).data.find(r => r.id === row.id)!;
      expect(after.regradeCount).toBe(row.regradeCount + 1);
    });

    it('refuses a key already used for another execution', async () => {
      const rows = (await list({ status: 'INTERNAL_ERROR' })).data.filter(
        r => r.regradable && r.id !== QUEUE_FULL_EXECUTION_ID,
      );
      await firstValueFrom(adapter.regrade(rows[0].id, 'key-1'));

      const failure = await failureOf(firstValueFrom(adapter.regrade(rows[1].id, 'key-1')));

      expect(failure.kind).toBe('idempotencyConflict');
    });

    it('refuses an execution that is not in INTERNAL_ERROR', async () => {
      const completed = (await list({ status: 'COMPLETED' })).data[0];

      const failure = await failureOf(firstValueFrom(adapter.regrade(completed.id, 'key-1')));

      expect(failure.kind).toBe('notRegradable');
    });

    it('refuses an unknown execution', async () => {
      const failure = await failureOf(firstValueFrom(adapter.regrade('nope', 'key-1')));

      expect(failure.kind).toBe('notFound');
    });

    it('refuses a request without an idempotency key', async () => {
      const row = await firstRegradable();

      const failure = await failureOf(firstValueFrom(adapter.regrade(row.id, '')));

      expect(failure.kind).toBe('missingKey');
    });

    it('answers a full queue with the time to wait, to demo the 429 message', async () => {
      const failure = await failureOf(
        firstValueFrom(adapter.regrade(QUEUE_FULL_EXECUTION_ID, 'key-1')),
      );

      expect(failure.kind).toBe('queueFull');
      expect(failure.retryAfterSeconds).toBeGreaterThan(0);
    });
  });

  describe('statistics', () => {
    it('reports graded submissions, the approval rate and the window of the failed tests', async () => {
      const stats = await firstValueFrom(
        adapter.statistics({ testsRepo: 'owner/repo', testsPath: 'tests' }),
      );

      expect(stats.gradedSubmissions).toBeLessThanOrEqual(stats.totalSubmissions);
      expect(stats.approvalRate).toBeGreaterThanOrEqual(0);
      expect(stats.approvalRate).toBeLessThanOrEqual(1);
      expect(stats.resultsWindow).toBeGreaterThanOrEqual(stats.resultsScanned);
      expect(stats.mostFailedTests.length).toBeGreaterThan(0);
    });
  });
});
