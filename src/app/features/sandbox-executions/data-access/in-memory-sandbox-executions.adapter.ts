import { Injectable, InjectionToken, inject } from '@angular/core';
import { Observable, defer, delay, of } from 'rxjs';

import { PaginatedResponse } from '../../../core/models/api-response.model';
import {
  ChallengeStatistics,
  SandboxExecution,
  SandboxExecutionQuery,
  SandboxRegradeAccepted,
} from '../../../core/models/sandbox-execution.model';
import { TestsScope } from '../../challenges/practical-challenges/auto-grading/data-access/execution-target/execution-target.models';
import {
  QUEUE_FULL_EXECUTION_ID,
  QUEUE_FULL_RETRY_AFTER_SECONDS,
  SAMPLE_STATISTICS,
  sampleExecutions,
} from './mocks/sandbox-executions.seed';
import {
  SandboxExecutionError,
  SandboxExecutionFailure,
  SandboxExecutionsPort,
} from './sandbox-executions.port';

/** Milliseconds the in-memory adapter waits before answering; specs set it to 0. */
export const IN_MEMORY_LATENCY_MS = new InjectionToken<number>('IN_MEMORY_LATENCY_MS');

const DEFAULT_LATENCY_MS = 250;

/**
 * Implementation of {@link SandboxExecutionsPort} that plays the Sandbox: it serves sample rows,
 * filters and paginates them like the proposed endpoint would, and answers a regrade with the same
 * outcomes as `POST /admin/executions/{id}/regrade` (202, 404, 409, 422, 429). A regrade changes
 * the sample, so the next listing shows the execution queued again.
 *
 * TODO(#575): confirmar contrato. It is the provider's default only until the listing exists; then
 * `sandbox-executions.providers.ts` points at `HttpSandboxExecutionsAdapter`.
 */
@Injectable()
export class InMemorySandboxExecutionsAdapter extends SandboxExecutionsPort {
  readonly isSimulated = true;

  private readonly latencyMs =
    inject(IN_MEMORY_LATENCY_MS, { optional: true }) ?? DEFAULT_LATENCY_MS;

  /** Sample rows by id; the challenge of each one is set when the page asks for them. */
  private readonly rows = new Map(
    sampleExecutions('').map(row => [row.id, row] satisfies [string, SandboxExecution]),
  );

  /** `Idempotency-Key` -> execution it served, to tell a replay from a clash. */
  private readonly keys = new Map<string, string>();

  list(query: SandboxExecutionQuery): Observable<PaginatedResponse<SandboxExecution>> {
    return this.respond(() => {
      const matching = [...this.rows.values()]
        .filter(row => this.matches(row, query))
        .sort((a, b) => Date.parse(b.queuedAt) - Date.parse(a.queuedAt));
      const start = query.page * query.pageSize;
      return {
        data: matching
          .slice(start, start + query.pageSize)
          .map(row => ({ ...row, challengeId: query.challengeId })),
        pagination: {
          page: query.page,
          pageSize: query.pageSize,
          totalItems: matching.length,
          totalPages: Math.ceil(matching.length / query.pageSize),
        },
        success: true,
        timestamp: new Date().toISOString(),
      };
    });
  }

  regrade(executionId: string, idempotencyKey: string): Observable<SandboxRegradeAccepted> {
    return this.respond(() => {
      if (!idempotencyKey) throw this.failure('missingKey');

      const served = this.keys.get(idempotencyKey);
      if (served !== undefined) {
        if (served !== executionId) throw this.failure('idempotencyConflict');
        return { executionId, status: this.rows.get(executionId)?.status ?? 'QUEUED' };
      }

      const row = this.rows.get(executionId);
      if (!row) throw this.failure('notFound');
      if (row.status !== 'INTERNAL_ERROR' || !row.regradable) throw this.failure('notRegradable');
      if (executionId === QUEUE_FULL_EXECUTION_ID) {
        throw this.failure('queueFull', QUEUE_FULL_RETRY_AFTER_SECONDS);
      }

      this.keys.set(idempotencyKey, executionId);
      this.rows.set(executionId, {
        ...row,
        status: 'QUEUED',
        finishedAt: null,
        errorCause: null,
        regradeCount: row.regradeCount + 1,
        regradable: false,
      });
      return { executionId, status: 'QUEUED' };
    });
  }

  statistics(scope: TestsScope): Observable<ChallengeStatistics> {
    return this.respond(() => ({ ...scope, ...SAMPLE_STATISTICS }));
  }

  private matches(row: SandboxExecution, query: SandboxExecutionQuery): boolean {
    const day = row.queuedAt.slice(0, 10);
    return (
      (!query.status || row.status === query.status) &&
      (!query.attemptId || row.attemptId === query.attemptId) &&
      (!query.from || day >= query.from) &&
      (!query.to || day <= query.to)
    );
  }

  private failure(
    kind: SandboxExecutionFailure,
    retryAfterSeconds?: number,
  ): SandboxExecutionError {
    return new SandboxExecutionError(kind, retryAfterSeconds ?? null);
  }

  /** Runs `produce` when subscribed and answers after the simulated latency; errors go through. */
  private respond<T>(produce: () => T): Observable<T> {
    return defer(() => of(produce())).pipe(delay(this.latencyMs));
  }
}
