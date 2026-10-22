/**
 * Contract of the Sandbox executions as a teacher sees them (tpi-sandbox#575 / #576).
 *
 * - The statuses are the six technical states of `ExecutionStatus` in the Sandbox. None is a
 *   business verdict: a failed test is a `COMPLETED` execution with a low score.
 * - The listing is NOT in the backend yet: its shape is the one the issue proposes.
 *   TODO(#575): confirmar contrato (field names, pagination envelope, `from`/`to` format).
 * - Regrade and statistics are real (PR 574 and PR 579). The case-converter interceptor maps
 *   their `snake_case` keys, so the models below are camelCase.
 */

export const SANDBOX_EXECUTION_STATUSES = [
  'QUEUED',
  'RUNNING',
  'COMPLETED',
  'TIMEOUT',
  'MEMORY_LIMIT',
  'INTERNAL_ERROR',
] as const;

export type SandboxExecutionStatus = (typeof SANDBOX_EXECUTION_STATUSES)[number];

/**
 * One row of the teacher listing. Dry-runs are never listed.
 * TODO(#575): confirmar contrato.
 */
export interface SandboxExecution {
  readonly id: string;
  readonly attemptId: string;
  readonly challengeId: string;
  readonly status: SandboxExecutionStatus;
  /** ISO-8601 instant at which the execution entered the queue. */
  readonly queuedAt: string;
  /** ISO-8601 instant at which it ended; `null` while it is `QUEUED` or `RUNNING`. */
  readonly finishedAt: string | null;
  /** Why it failed; only present when the status is `INTERNAL_ERROR`. */
  readonly errorCause: string | null;
  /** How many times a teacher asked to run it again. */
  readonly regradeCount: number;
  /** Whether a teacher may run it again now. */
  readonly regradable: boolean;
}

/**
 * Filters of the listing. `challengeId` is mandatory in v1 of the endpoint.
 * `page` is zero-based, like `GenericPagination`.
 * TODO(#575): confirmar contrato (`from`/`to` are sent as `yyyy-MM-dd`; page base).
 */
export interface SandboxExecutionQuery {
  readonly challengeId: string;
  readonly status?: SandboxExecutionStatus;
  /** First day of the range, `yyyy-MM-dd`, included. */
  readonly from?: string;
  /** Last day of the range, `yyyy-MM-dd`, included. */
  readonly to?: string;
  readonly attemptId?: string;
  readonly page: number;
  readonly pageSize: number;
}

/**
 * One page of the listing, in the shape of the page the Sandbox already returns for
 * `GET /executions?attempt_id` (`ExecutionPageResponse`): `page` is zero-based.
 * It is not the `PaginatedResponse` envelope of the other services.
 * TODO(#575): confirmar contrato.
 */
export interface SandboxExecutionPage {
  readonly items: readonly SandboxExecution[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
}

/** Body of `202` from `POST /admin/executions/{id}/regrade`. */
export interface SandboxRegradeAccepted {
  readonly executionId: string;
  readonly status: SandboxExecutionStatus;
}

/** One entry of `most_failed_tests`. */
export interface FailedTestStatistic {
  readonly className: string;
  readonly methodName: string;
  readonly suite: string;
  readonly failureCount: number;
}

/**
 * Body of `GET /grading/challenges/statistics` (PR 579).
 *
 * - `approvalRate` is approved over GRADED submissions, from 0 to 1, and `null` while none is
 *   graded. Submissions still in flight do not lower it.
 * - `mostFailedTests` only covers the last `resultsWindow` results; `resultsScanned` is how many
 *   of them existed. `SKIPPED` and `NOT_RUN` tests are not failures.
 */
export interface ChallengeStatistics {
  readonly testsRepo: string;
  readonly testsPath: string;
  readonly totalSubmissions: number;
  readonly gradedSubmissions: number;
  readonly approvedSubmissions: number;
  readonly approvalRate: number | null;
  readonly averageScore: number | null;
  readonly resultsScanned: number;
  readonly resultsWindow: number;
  readonly mostFailedTests: readonly FailedTestStatistic[];
}
