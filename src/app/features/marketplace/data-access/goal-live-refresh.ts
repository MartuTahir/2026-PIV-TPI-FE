/**
 * How often a goal detail reads data again while the goal is settling or forfeiting,
 * so the completion or failure outcome shows up promptly.
 */
export const GOAL_SETTLING_POLL_MS = 2_000;

/** Statuses during which the backend is settling the goal outcome. */
const SETTLING_GOAL_STATUSES: ReadonlySet<string> = new Set(['SETTLING', 'FORFEITING']);

/** Terminal statuses where the goal has concluded and will not change on its own. */
const TERMINAL_GOAL_STATUSES: ReadonlySet<string> = new Set([
  'FUNDED',
  'COMPLETED',
  'FAILED',
  'CANCELLED',
]);

/** Whether the goal is currently in an in-progress settlement status. */
export function goalIsSettling(status: string | null | undefined): boolean {
  return !!status && SETTLING_GOAL_STATUSES.has(status);
}

/** Whether the goal has reached a terminal status (funded/completed, failed or cancelled). */
export function goalIsTerminal(status: string | null | undefined): boolean {
  return !!status && TERMINAL_GOAL_STATUSES.has(status);
}
