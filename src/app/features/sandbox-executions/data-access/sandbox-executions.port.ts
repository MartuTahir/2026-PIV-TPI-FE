import { Observable } from 'rxjs';

import { PaginatedResponse } from '../../../core/models/api-response.model';
import {
  ChallengeStatistics,
  SandboxExecution,
  SandboxExecutionQuery,
  SandboxRegradeAccepted,
} from '../../../core/models/sandbox-execution.model';
import { TestsScope } from '../../challenges/practical-challenges/auto-grading/data-access/execution-target/execution-target.models';

/**
 * Why a call to the Sandbox failed, in the words the page has a message for. The page never reads
 * a status code: every adapter maps its transport errors to one of these.
 *
 * - `forbidden` (403), `notFound` (404).
 * - `notRegradable` (409 `SANDBOX_EXECUTION_NOT_REGRADABLE`): the execution is not in INTERNAL_ERROR.
 * - `idempotencyConflict` (409 `SANDBOX_IDEMPOTENCY_CONFLICT`): the key served another execution.
 * - `missingKey` (422): the request went out without `Idempotency-Key`.
 * - `queueFull` (429): the global queue is full; `retryAfterSeconds` says when to try again.
 * - `network`: the request never got an answer.
 */
export type SandboxExecutionFailure =
  | 'forbidden'
  | 'notFound'
  | 'notRegradable'
  | 'idempotencyConflict'
  | 'missingKey'
  | 'queueFull'
  | 'network'
  | 'unknown';

/** Error every {@link SandboxExecutionsPort} raises, so the page does not know the transport. */
export class SandboxExecutionError extends Error {
  constructor(
    readonly kind: SandboxExecutionFailure,
    readonly retryAfterSeconds: number | null = null,
    options?: ErrorOptions,
  ) {
    super(`The Sandbox call failed: ${kind}`, options);
    this.name = 'SandboxExecutionError';
  }
}

/**
 * Single data gateway of the teacher executions screen (same pattern as `RankingDataPort`).
 * Switching the implementation is one line in `sandbox-executions.providers.ts`:
 *
 *   { provide: SandboxExecutionsPort, useClass: HttpSandboxExecutionsAdapter }
 *
 * TODO(#575): confirmar contrato. The listing endpoint does not exist yet, so the providers
 * still point at the in-memory adapter.
 */
export abstract class SandboxExecutionsPort {
  /** True while the adapter serves sample data, so the screen can say so. */
  abstract readonly isSimulated: boolean;

  /** Executions of one challenge, newest first. Fails with a {@link SandboxExecutionError}. */
  abstract list(query: SandboxExecutionQuery): Observable<PaginatedResponse<SandboxExecution>>;

  /**
   * Asks the Sandbox to run an INTERNAL_ERROR execution again. The run does not use an attempt of
   * the student. The same `idempotencyKey` for the same execution is a replay, not a second run.
   */
  abstract regrade(executionId: string, idempotencyKey: string): Observable<SandboxRegradeAccepted>;

  /** Statistics of the challenge whose tests live in `scope`. */
  abstract statistics(scope: TestsScope): Observable<ChallengeStatistics>;
}
