import {
  ChallengeStatistics,
  SandboxExecution,
  SandboxExecutionStatus,
} from '../../../../core/models/sandbox-execution.model';

/** Execution whose regrade always answers `429`, so the queue-full message can be demoed. */
export const QUEUE_FULL_EXECUTION_ID = 'exec-queue-full';

/** Seconds the sample `429` asks the teacher to wait. */
export const QUEUE_FULL_RETRY_AFTER_SECONDS = 30;

/** The sample is dated from this instant, so it does not change between loads. */
const SAMPLE_NOW = Date.parse('2026-10-20T15:00:00Z');

/** Causes the Sandbox reports for an INTERNAL_ERROR that can be retried (issue 555). */
const CAUSES = ['runner_unavailable', 'download_failed', 'result_not_delivered'] as const;

interface SampleRow {
  readonly status: SandboxExecutionStatus;
  readonly durationSeconds: number | null;
  readonly errorCause?: string;
  readonly regradeCount?: number;
  readonly regradable?: boolean;
  readonly id?: string;
}

/**
 * Sample listing. Every challenge gets the same rows: the in-memory adapter does not know the real
 * challenges, it only needs enough variety to show every state of the table.
 * TODO(#575): confirmar contrato. Delete with the in-memory adapter once the listing exists.
 */
const SAMPLE: readonly SampleRow[] = [
  { status: 'QUEUED', durationSeconds: null },
  { status: 'RUNNING', durationSeconds: null },
  {
    status: 'INTERNAL_ERROR',
    durationSeconds: 140,
    errorCause: CAUSES[0],
    regradable: true,
  },
  { status: 'COMPLETED', durationSeconds: 48 },
  { status: 'COMPLETED', durationSeconds: 52 },
  { status: 'TIMEOUT', durationSeconds: 300 },
  { status: 'COMPLETED', durationSeconds: 61 },
  {
    status: 'INTERNAL_ERROR',
    durationSeconds: 95,
    errorCause: CAUSES[1],
    regradeCount: 1,
    regradable: true,
  },
  { status: 'COMPLETED', durationSeconds: 44 },
  { status: 'COMPLETED', durationSeconds: 57 },
  { status: 'MEMORY_LIMIT', durationSeconds: 112 },
  { status: 'COMPLETED', durationSeconds: 49 },
  {
    status: 'INTERNAL_ERROR',
    durationSeconds: 180,
    errorCause: CAUSES[2],
    regradable: true,
    id: QUEUE_FULL_EXECUTION_ID,
  },
  { status: 'COMPLETED', durationSeconds: 53 },
  { status: 'COMPLETED', durationSeconds: 47 },
  {
    status: 'INTERNAL_ERROR',
    durationSeconds: 210,
    errorCause: 'run_folder_unavailable',
    regradable: false,
  },
  { status: 'COMPLETED', durationSeconds: 58 },
  { status: 'TIMEOUT', durationSeconds: 300 },
  { status: 'COMPLETED', durationSeconds: 50 },
  { status: 'COMPLETED', durationSeconds: 46 },
  { status: 'COMPLETED', durationSeconds: 55 },
  { status: 'COMPLETED', durationSeconds: 43 },
  { status: 'COMPLETED', durationSeconds: 60 },
  { status: 'COMPLETED', durationSeconds: 51 },
  { status: 'COMPLETED', durationSeconds: 45 },
  { status: 'COMPLETED', durationSeconds: 56 },
  { status: 'COMPLETED', durationSeconds: 54 },
  { status: 'COMPLETED', durationSeconds: 49 },
];

/** Minutes between two sample executions: about four days of history in total. */
const MINUTES_BETWEEN_ROWS = 200;

/**
 * Builds the sample rows, newest first.
 * @param challengeId challenge the rows are attributed to
 * @returns a fresh, mutable copy of the sample
 */
export function sampleExecutions(challengeId: string): SandboxExecution[] {
  return SAMPLE.map((row, index) => {
    const queued = SAMPLE_NOW - (index * MINUTES_BETWEEN_ROWS + 5) * 60_000;
    const finished = row.durationSeconds === null ? null : queued + row.durationSeconds * 1000;
    return {
      id: row.id ?? `exec-${String(index + 1).padStart(2, '0')}`,
      attemptId: `attempt-${String((index % 9) + 1).padStart(2, '0')}`,
      challengeId,
      status: row.status,
      queuedAt: new Date(queued).toISOString(),
      finishedAt: finished === null ? null : new Date(finished).toISOString(),
      errorCause: row.errorCause ?? null,
      regradeCount: row.regradeCount ?? 0,
      regradable: row.regradable ?? false,
    };
  });
}

/** Sample statistics: 25 of 31 submissions graded, the rest still in flight. */
export const SAMPLE_STATISTICS: Omit<ChallengeStatistics, 'testsRepo' | 'testsPath'> = {
  totalSubmissions: 31,
  gradedSubmissions: 25,
  approvedSubmissions: 18,
  approvalRate: 0.72,
  averageScore: 71.4,
  resultsScanned: 25,
  resultsWindow: 1000,
  mostFailedTests: [
    {
      className: 'com.example.CartTest',
      methodName: 'appliesDiscountOnlyOnce',
      suite: 'CartTest',
      failureCount: 9,
    },
    {
      className: 'com.example.CartTest',
      methodName: 'rejectsNegativeQuantity',
      suite: 'CartTest',
      failureCount: 5,
    },
    {
      className: 'com.example.InvoiceTest',
      methodName: 'roundsToTwoDecimals',
      suite: 'InvoiceTest',
      failureCount: 3,
    },
  ],
};
