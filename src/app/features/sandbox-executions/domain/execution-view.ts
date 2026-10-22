import { SandboxExecutionStatus } from '../../../core/models/sandbox-execution.model';
import { StatusFamily } from '../../../core/ui/status/status-tone';

/**
 * Family of the shared status map for each technical status of the Sandbox. The student's own
 * limits (time, memory) ask for attention; only a failure of the Sandbox itself is a failure.
 */
const FAMILY_BY_STATUS: Readonly<Record<SandboxExecutionStatus, StatusFamily>> = {
  QUEUED: 'idle',
  RUNNING: 'running',
  COMPLETED: 'done',
  TIMEOUT: 'attention',
  MEMORY_LIMIT: 'attention',
  INTERNAL_ERROR: 'failed',
};

/** Causes of an INTERNAL_ERROR the Sandbox reports today (tpi-sandbox issue 555). */
const KNOWN_CAUSES: ReadonlySet<string> = new Set([
  'runner_unavailable',
  'download_failed',
  'result_not_delivered',
  'run_folder_unavailable',
]);

/**
 * @param status technical status of an execution
 * @returns the family that decides tone, icon and appearance of its badge
 */
export function statusFamily(status: SandboxExecutionStatus): StatusFamily {
  return FAMILY_BY_STATUS[status];
}

/**
 * @param queuedAt ISO-8601 instant the execution entered the queue
 * @param finishedAt ISO-8601 instant it ended, or `null` while it has not
 * @returns whole seconds from the queue to the end; `null` without an end or with unreadable dates
 */
export function durationSeconds(queuedAt: string, finishedAt: string | null): number | null {
  if (finishedAt === null) return null;
  const start = Date.parse(queuedAt);
  const end = Date.parse(finishedAt);
  if (Number.isNaN(start) || Number.isNaN(end)) return null;
  return Math.max(0, Math.floor((end - start) / 1000));
}

/**
 * @param cause error cause code reported by the Sandbox
 * @returns the i18n key of its plain-language text; a code nobody wrote text for gets the generic
 *   one, so the screen never shows a raw code. `null` when there is no cause.
 */
export function causeKey(cause: string | null): string | null {
  if (cause === null) return null;
  return `sandboxExecutions.causes.${KNOWN_CAUSES.has(cause) ? cause : 'unknown'}`;
}

/**
 * Minutes after which the Motor (tpi-practical-challenge) stops waiting for a correction: the default
 * `max-age` of its sweeper. Past it the correction is closed as an error, and a later regrade of the
 * Sandbox no longer reaches the grade of the student (tpi-practical-challenge#253).
 */
export const MOTOR_WINDOW_MINUTES = 60;

/**
 * @param queuedAt ISO-8601 instant the execution entered the queue
 * @param now instant to compare with, in milliseconds since the epoch
 * @returns whether the Motor has probably stopped waiting for this correction; `false` with an
 *   unreadable date
 */
export function isPastMotorWindow(queuedAt: string, now: number = Date.now()): boolean {
  const start = Date.parse(queuedAt);
  return !Number.isNaN(start) && now - start > MOTOR_WINDOW_MINUTES * 60_000;
}
