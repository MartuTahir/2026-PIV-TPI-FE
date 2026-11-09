import { CLOSED_STATUSES, type PrivacyRequestStatus } from './privacy.models';

export type DeadlineLevel = 'ok' | 'warning' | 'overdue' | 'closed';

export interface DeadlineState {
  readonly level: DeadlineLevel;
  /** Whole days until the deadline; negative once overdue. `null` when there is no deadline. */
  readonly daysLeft: number | null;
}

const DAY_MS = 86_400_000;

/**
 * Semaphore of a request deadline. An overdue request is NOT closed: it keeps its level until
 * someone answers (Ley 25.326 art. 14.2 and 16.3), so only a closing status ends the clock.
 */
export function deadlineState(
  request: {
    readonly status: PrivacyRequestStatus;
    readonly dueAt?: string;
    readonly warningAt?: string;
    readonly overdue?: boolean;
  },
  now: Date = new Date(),
): DeadlineState {
  if (CLOSED_STATUSES.includes(request.status)) return { level: 'closed', daysLeft: null };
  if (!request.dueAt) return { level: request.overdue ? 'overdue' : 'ok', daysLeft: null };
  const daysLeft = Math.ceil((new Date(request.dueAt).getTime() - now.getTime()) / DAY_MS);
  if (request.overdue || daysLeft < 0) return { level: 'overdue', daysLeft };
  const warning = request.warningAt
    ? new Date(request.warningAt).getTime() <= now.getTime()
    : false;
  return { level: warning ? 'warning' : 'ok', daysLeft };
}

/** Whole minutes left of a privacy elevation; 0 once expired or unknown. */
export function elevationMinutesLeft(expiresAt: string | null, now: Date = new Date()): number {
  if (!expiresAt) return 0;
  return Math.max(0, Math.ceil((new Date(expiresAt).getTime() - now.getTime()) / 60_000));
}
