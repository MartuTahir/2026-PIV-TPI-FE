import { I18nPort } from '../../../core/i18n';
import { GoalStatus, GoalSummary } from './course-goals-manage.models';
import { goalDeadlineState, goalRemainingMs } from './goal-deadline';
import { parseMarketDateTime } from './offer-publication';

const MINUTE_MS = 60_000;

/** Tone of each goal lifecycle status badge, shared by the goal cards, rows and detail pages. */
export const GOAL_STATUS_TONE: Record<
  GoalStatus,
  'primary' | 'secondary' | 'success' | 'danger' | 'gold' | 'neutral'
> = {
  DRAFT: 'neutral',
  OPEN: 'primary',
  SETTLING: 'gold',
  FUNDED: 'success',
  FORFEITING: 'gold',
  FAILED: 'danger',
  CANCELLED: 'neutral',
};

/** An action on a managed goal; each name is its key under `marketplace.goals.manage.actions`. */
export type GoalAction = 'viewDetail' | 'publish' | 'edit' | 'discardDraft' | 'cancel';

const MUTATIONS: Partial<Record<GoalStatus, readonly GoalAction[]>> = {
  DRAFT: ['publish', 'edit', 'discardDraft'],
  OPEN: ['edit', 'cancel'],
};

/**
 * Actions the professor can take on a goal, in display order. Only drafts and open goals
 * change; any other status, or a read-only professor, can only open the detail.
 * @param status the goal status
 * @param readOnly the professor cannot change the course market
 * @returns the actions to offer
 */
export function goalActionsFor(status: GoalStatus, readOnly: boolean): readonly GoalAction[] {
  return readOnly ? ['viewDetail'] : ['viewDetail', ...(MUTATIONS[status] ?? [])];
}

/** Closing date of a goal and, while it runs, the time left, as separate pieces. */
export interface GoalDeadlineText {
  readonly date: string;
  readonly remaining: string | null;
}

/**
 * The closing date in the active locale and the time left on the given clock.
 * @param i18n translation port, read in the active language
 * @param goal the goal
 * @param now the clock the time left is measured against
 * @returns the date (the raw value when unreadable) and the time left, `null` once nothing is left
 */
export function goalDeadlineText(
  i18n: I18nPort,
  goal: Pick<GoalSummary, 'status' | 'closesAt'>,
  now: Date,
): GoalDeadlineText {
  const closesAt = parseMarketDateTime(goal.closesAt);
  const date = closesAt
    ? closesAt.toLocaleDateString(i18n.locale(), {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : goal.closesAt;
  const remainingMs = goalRemainingMs(goal, now);
  const state = goalDeadlineState(goal, now);
  const running = state === 'RUNNING' || state === 'CLOSING_SOON';
  return {
    date,
    remaining:
      running && remainingMs !== undefined && remainingMs > 0
        ? remainingText(i18n, remainingMs)
        : null,
  };
}

/** Days while more than one is left, then hours, and minutes for the last two hours. */
function remainingText(i18n: I18nPort, remainingMs: number): string {
  const minutes = Math.floor(remainingMs / MINUTE_MS);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (days > 1) {
    return i18n.t('marketplace.goals.manage.units.daysRemaining', { count: days });
  }
  if (hours >= 2) {
    return i18n.t('marketplace.goals.manage.units.hoursRemaining', { count: hours });
  }
  return i18n.t('marketplace.goals.manage.units.minutesRemaining', {
    count: Math.max(1, minutes),
  });
}

/**
 * A coin amount with the thousands grouped in the active language, e.g. "12.500".
 * @param i18n translation port, read in the active language
 * @param amount the amount
 * @returns the formatted amount
 */
export function formatGoalAmount(i18n: I18nPort, amount: number): string {
  return new Intl.NumberFormat(i18n.locale()).format(amount);
}
