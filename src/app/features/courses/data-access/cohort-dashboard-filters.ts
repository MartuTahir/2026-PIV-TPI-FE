import { lastIsoWeeksRange } from './cohort-xp-weeks';

/** Longest period Roadmap answers: it refuses a start before `to` minus 53 weeks. */
export const MAX_PERIOD_WEEKS = 53;

/** Query parameters that keep the filters of the summary tab in the URL. */
export const STUDENT_QUERY_PARAM = 'student';
export const FROM_QUERY_PARAM = 'from';
export const TO_QUERY_PARAM = 'to';

const DAY_MS = 24 * 60 * 60 * 1000;
const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** What the summary tab is filtered by. */
export interface CohortDashboardFilters {
  /** User id of the chosen student; empty for the whole cohort. */
  studentId: string;
  /** First day of the period, `YYYY-MM-DD`, inclusive; empty while it is not a complete date. */
  from: string;
  /** Last day of the period, `YYYY-MM-DD`, inclusive; empty while it is not a complete date. */
  to: string;
}

/** A student the summary tab can be filtered by. */
export interface CohortDashboardStudentOption {
  /** User id of the student. */
  id: string;
  name: string;
}

/** Why a period cannot be asked for. */
export type PeriodProblem = 'incomplete' | 'inverted' | 'future' | 'tooLong';

/** The filters as the URL carries them; a missing parameter is `null` or absent. */
export interface CohortDashboardQuery {
  student?: string | null;
  from?: string | null;
  to?: string | null;
}

/** Days since the epoch of a `YYYY-MM-DD` day, or `null` when it is not a real day. */
function dayNumber(day: string): number | null {
  const match = ISO_DAY.exec(day);
  if (!match) {
    return null;
  }
  const [year, month, date] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const time = Date.UTC(year, month - 1, date);
  // `Date.UTC` rolls 2026-02-30 over to March: a real day survives the round trip.
  return new Date(time).toISOString().slice(0, 10) === day ? time / DAY_MS : null;
}

/**
 * The filters the tab opens with: the whole cohort and the last twelve ISO weeks, the period the
 * weekly XP always had.
 *
 * @param today day to count from, as `YYYY-MM-DD` in the student zone
 */
export function defaultDashboardFilters(today: string): CohortDashboardFilters {
  return { studentId: '', ...lastIsoWeeksRange(today) };
}

/**
 * @param from first day, `YYYY-MM-DD`
 * @param to last day, `YYYY-MM-DD`
 * @param today latest day that may be asked, `YYYY-MM-DD`
 * @returns why the period cannot be asked for, or `null` when it can
 */
export function periodProblem(from: string, to: string, today: string): PeriodProblem | null {
  const start = dayNumber(from);
  const end = dayNumber(to);
  const last = dayNumber(today);
  if (start === null || end === null || last === null) {
    return 'incomplete';
  }
  if (start > last || end > last) {
    return 'future';
  }
  if (start > end) {
    return 'inverted';
  }
  return end - start > MAX_PERIOD_WEEKS * 7 ? 'tooLong' : null;
}

/**
 * Reads the filters of a link. A period that cannot be asked for (missing, half written, inverted)
 * falls back to the default one as a whole, so a bad link never sends a bad request.
 *
 * @param query parameters of the URL
 * @param today latest day that may be asked, `YYYY-MM-DD`
 */
export function filtersFromQuery(
  query: CohortDashboardQuery,
  today: string,
): CohortDashboardFilters {
  const defaults = defaultDashboardFilters(today);
  const studentId = query.student?.trim() ?? '';
  const from = query.from ?? '';
  const to = query.to ?? '';
  return periodProblem(from, to, today) === null
    ? { studentId, from, to }
    : { ...defaults, studentId };
}

/**
 * The parameters to write in the URL; a value equal to the default is removed (`null`), so the
 * plain tab keeps its plain URL.
 *
 * @param filters filters to keep, already valid
 * @param today latest day that may be asked, `YYYY-MM-DD`
 */
export function filtersToQuery(
  filters: CohortDashboardFilters,
  today: string,
): Record<string, string | null> {
  const defaults = defaultDashboardFilters(today);
  const defaultPeriod = filters.from === defaults.from && filters.to === defaults.to;
  return {
    [STUDENT_QUERY_PARAM]: filters.studentId || null,
    [FROM_QUERY_PARAM]: defaultPeriod ? null : filters.from,
    [TO_QUERY_PARAM]: defaultPeriod ? null : filters.to,
  };
}

/** Whether two sets of filters say the same. */
export function sameDashboardFilters(
  first: CohortDashboardFilters,
  second: CohortDashboardFilters,
): boolean {
  return (
    first.studentId === second.studentId && first.from === second.from && first.to === second.to
  );
}
