import { GoalMyContribution, GoalStatus, GoalStudentView } from './course-goals-student.models';

/** Tabs of the student goals list (US-9481). */
export type StudentGoalTab = 'inProgress' | 'finished';

/**
 * Statuses shown under "Abiertas": the goal still accepts contributions, or it is
 * settling or forfeiting and has not reached a final result yet.
 */
const IN_PROGRESS_STATUSES: ReadonlySet<GoalStatus> = new Set(['OPEN', 'SETTLING', 'FORFEITING']);

/**
 * Tab a goal belongs to in the student list.
 * @param status the goal status
 * @returns `inProgress` while the goal has no final result, `finished` otherwise
 */
export function studentGoalTab(status: GoalStatus): StudentGoalTab {
  return IN_PROGRESS_STATUSES.has(status) ? 'inProgress' : 'finished';
}

/** Translation key and params of the time left until a goal closes. */
export interface RemainingTimeText {
  key: string;
  params?: Record<string, number>;
}

const HOUR = 3600;
const DAY = 24 * HOUR;

/**
 * Time left until the goal closes, from the server's `remainingSeconds` (never the
 * local clock, which may be skewed).
 * @param remainingSeconds seconds until `closesAt`; 0 when the goal is not OPEN
 * @returns the text to show, or `null` when there is no time left to show
 */
export function remainingTimeText(remainingSeconds: number): RemainingTimeText | null {
  if (remainingSeconds <= 0) return null;
  if (remainingSeconds >= 2 * DAY) {
    return {
      key: 'marketplace.goals.student.remaining.days',
      params: { count: Math.floor(remainingSeconds / DAY) },
    };
  }
  if (remainingSeconds >= DAY) return { key: 'marketplace.goals.student.remaining.oneDay' };
  if (remainingSeconds >= HOUR) {
    return {
      key: 'marketplace.goals.student.remaining.hours',
      params: { count: Math.floor(remainingSeconds / HOUR) },
    };
  }
  return { key: 'marketplace.goals.student.remaining.lessThanHour' };
}

/**
 * Formats a goal date (tpi-market sends a zoneless `LocalDateTime`) for the active locale.
 * @param value the ISO date
 * @param locale the active locale
 * @returns the formatted date, or the raw value when it cannot be parsed
 */
export function formatGoalDate(value: string, locale: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
}

/**
 * Whether the student put coins in the goal, even if they were later returned or charged.
 * @param mine the student's own contribution
 * @returns true when the student has a contribution that was not rejected
 */
export function hasContributed(mine: GoalMyContribution | null | undefined): boolean {
  if (!mine) return false;
  if (mine.status === 'REJECTED') return false;
  return mine.status !== null || mine.confirmedAmount > 0 || mine.pendingAmount > 0;
}

/** Callout that explains where a goal that no longer takes contributions stands. */
export interface GoalOutcomeText {
  tone: 'info' | 'success' | 'warning';
  titleKey: string;
  descriptionKey: string;
  params?: Record<string, string>;
}

const TERMINAL = 'marketplace.goals.student.detail.terminal';

/**
 * Outcome of a goal from the calling student's point of view: whether they get the item,
 * got their coins back or lost them.
 * @param goal the student view of the goal
 * @returns the callout to show, or `null` while the goal is OPEN
 */
export function goalOutcomeText(goal: GoalStudentView): GoalOutcomeText | null {
  const contributed = hasContributed(goal.myContribution);
  switch (goal.status) {
    case 'SETTLING':
      return {
        tone: 'info',
        titleKey: `${TERMINAL}.settlingTitle`,
        descriptionKey: `${TERMINAL}.settlingDescription`,
      };
    case 'FORFEITING':
      return {
        tone: 'warning',
        titleKey: `${TERMINAL}.forfeitingTitle`,
        descriptionKey: `${TERMINAL}.forfeitingDescription`,
      };
    case 'FUNDED':
      if (goal.benefitType === 'EXTERNAL') {
        return {
          tone: 'success',
          titleKey: `${TERMINAL}.fundedTitle`,
          descriptionKey: `${TERMINAL}.fundedExternal`,
          params: { title: goal.externalBenefit?.title ?? goal.title },
        };
      }
      return {
        tone: 'success',
        titleKey: `${TERMINAL}.fundedTitle`,
        descriptionKey: contributed
          ? `${TERMINAL}.fundedItemContributor`
          : `${TERMINAL}.fundedItemNonContributor`,
      };
    case 'FAILED': {
      const policy = goal.onFailure === 'FORFEIT' ? 'Forfeit' : 'Refund';
      return {
        tone: 'warning',
        titleKey: `${TERMINAL}.failedTitle`,
        descriptionKey: `${TERMINAL}.failed${policy}${contributed ? 'Contributor' : 'Generic'}`,
      };
    }
    case 'CANCELLED':
      return {
        tone: 'info',
        titleKey: `${TERMINAL}.cancelledTitle`,
        descriptionKey: contributed
          ? `${TERMINAL}.cancelledContributor`
          : `${TERMINAL}.cancelledGeneric`,
      };
    default:
      return null;
  }
}

/** Why an OPEN goal leaves the student nothing left to contribute. */
export type AllowanceBlockReason = 'fixedPaid' | 'maxReached' | 'goalCommitted';

/**
 * Explains a zero `remainingAllowance` on an OPEN goal, with the same rules as tpi-market.
 * @param goal the student view of the goal
 * @returns the reason, or `null` when the student can still contribute or the goal is not OPEN
 */
export function allowanceBlockReason(goal: GoalStudentView): AllowanceBlockReason | null {
  if (goal.status !== 'OPEN' || goal.myContribution.remainingAllowance > 0) return null;
  const mine = goal.myContribution;
  const contributed = mine.confirmedAmount + mine.pendingAmount;
  if (goal.contributionMode === 'FIXED' && contributed > 0) return 'fixedPaid';
  if (
    goal.contributionMode === 'FREE' &&
    goal.maxPerStudent != null &&
    contributed >= goal.maxPerStudent
  ) {
    return 'maxReached';
  }
  return 'goalCommitted';
}
