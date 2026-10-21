/**
 * Public status of a dry-run, as the Sandbox reports it. A job closed by a watchdog arrives as
 * `INTERNAL_ERROR`.
 */
export type DryRunStatus =
  'QUEUED' | 'RUNNING' | 'COMPLETED' | 'TIMEOUT' | 'MEMORY_LIMIT' | 'INTERNAL_ERROR';

/**
 * Statuses after which the Sandbox never changes the dry-run again.
 */
export const DRY_RUN_TERMINAL_STATUSES: readonly DryRunStatus[] = [
  'COMPLETED',
  'TIMEOUT',
  'MEMORY_LIMIT',
  'INTERNAL_ERROR',
];

/**
 * Repository and commit of the model solution or of the private tests.
 */
export interface DryRunRepoRef {
  readonly repo: string;
  /** Full commit sha, `^[0-9a-f]{40}$`. */
  readonly sha: string;
}

/**
 * Where the model solution and the private tests of a challenge live. It is the injection
 * point of the data that G05 still has to define.
 */
export interface DryRunTarget {
  readonly source: DryRunRepoRef;
  readonly tests: DryRunRepoRef & { readonly path: string };
}

/**
 * Body of `POST /executions/dry-run` (camelCase; the interceptor sends it as snake_case).
 */
export interface DryRunRequest extends DryRunTarget {
  /** Compiled `grading.yml` text, up to 256 KiB. */
  readonly gradingConfig: string;
}

/**
 * `202` body of the POST.
 */
export interface DryRunAccepted {
  readonly dryRunId: string;
  readonly status: DryRunStatus;
  readonly configSha256: string;
}

/**
 * Points earned out of the points available.
 */
export interface DryRunScore {
  readonly earned: number;
  readonly max: number;
}

/**
 * Outcome of compiling the model solution; the Sandbox sends the status only.
 */
export interface DryRunCompilation {
  /** `OK` or `FAILED`. */
  readonly status: string;
}

/**
 * One suite of a completed dry-run. `score`, `passedTests` and `totalTests` are missing when the
 * Sandbox did not recompute them.
 */
export interface DryRunSuiteWire {
  readonly id: string;
  /** `COMPLETED`, `TIMEOUT`, `OOM` or `ERROR`, as the agent reported it. */
  readonly status: string;
  readonly score?: DryRunScore;
  readonly passedTests?: number;
  readonly totalTests?: number;
}

/**
 * One test method of a completed dry-run. The list is flat: `suite` is the owner suite id.
 */
export interface DryRunTestWire {
  readonly suite: string;
  readonly className: string;
  readonly methodName: string;
  readonly tags: readonly string[];
  /** `PASSED`, `FAILED`, `ERROR` or `SKIPPED`. */
  readonly status: string;
}

/**
 * Body of `GET /executions/dry-run/{dryRunId}`. `score` shows once the job completed;
 * `compilation`, `suites` and `tests` only with `status = COMPLETED`.
 */
export interface DryRunResult {
  readonly dryRunId: string;
  readonly status: DryRunStatus;
  readonly configSha256: string;
  readonly createdAt: string;
  readonly completedAt?: string;
  readonly score?: DryRunScore;
  readonly compilation?: DryRunCompilation;
  readonly suites?: readonly DryRunSuiteWire[];
  readonly tests?: readonly DryRunTestWire[];
}

/**
 * Whether the status closes the dry-run.
 * @param status status reported by the Sandbox
 * @returns true when no later poll can change the result
 */
export function isTerminalDryRunStatus(status: DryRunStatus): boolean {
  return DRY_RUN_TERMINAL_STATUSES.includes(status);
}
