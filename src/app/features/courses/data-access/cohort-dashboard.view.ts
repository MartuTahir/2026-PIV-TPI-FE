import { CohortSummary, DashboardDataStatus, SummaryPeriod } from './cohort-dashboard.models';
import type { RegionalFormatService } from '../../../core/format';
import { formatDayText } from './cohort-xp-weeks';

/** How the days of a period are written in the notes of the summary: the same as the toolbar. */
const PERIOD_DAY: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' };

/** What the enrollment card shows. Every number is a count the backend sent, never recalculated. */
export interface CohortEnrollmentView {
  validated: number;
  pending: number;
  rejected: number;
  /** Kept apart: withdrawals are not part of the other three. */
  withdrawn: number;
  /** Invited students who did not finish enrolling once the cohort's alert days passed. */
  unfinishedInvitations: number;
  /** Days the cohort waits before alerting; `null` when the cohort has none configured. */
  registrationAlertDays: number | null;
  groups: number;
  /** People with an active assignment, managers included. */
  teamMembers: number;
  /** The cohort has no enrollments, withdrawals or invitations yet, so every count is a real zero. */
  isEmpty: boolean;
}

/** What the attendance average can show: the value, or the reason there is none. Never a 0. */
export type AttendanceAverage =
  | { readonly kind: 'value'; readonly percent: number }
  | { readonly kind: 'noData' | 'noClassesInPeriod' | 'insufficientSample' | 'unavailable' };

/** What the attendance card shows. */
export interface CohortAttendanceView {
  average: AttendanceAverage;
  classesGiven: number;
  flaggedStudents: number;
}

/**
 * @param summary counters of the cohort, as Courses sent them
 * @returns the numbers of the enrollment card; the statuses Courses left out count as zero
 */
export function toEnrollmentView(summary: CohortSummary): CohortEnrollmentView {
  const { enrollments, invitations } = summary;
  return {
    validated: enrollments.byStatus.VALIDATED ?? 0,
    pending: enrollments.byStatus.PENDING ?? 0,
    rejected: enrollments.byStatus.REJECTED ?? 0,
    withdrawn: enrollments.withdrawn,
    unfinishedInvitations: invitations.unfinishedAfterAlertDays,
    registrationAlertDays: invitations.registrationAlertDays,
    groups: summary.groups,
    teamMembers: summary.professors,
    isEmpty: summary.status === 'NO_DATA',
  };
}

/**
 * Only the attendance average depends on the attendance status: the classes given and the flagged
 * students are shown as they come, so a hidden average does not hide them. `NO_DATA` under a period
 * Courses applied means no class in that period, not that no class was ever given.
 *
 * @param summary counters of the cohort, as Courses sent them
 * @returns the numbers of the attendance card
 */
export function toAttendanceView(summary: CohortSummary): CohortAttendanceView {
  const { status, averagePercent, classesGiven, flaggedStudents } = summary.attendance;
  return {
    average: attendanceAverage(status, averagePercent, summary.period !== null),
    classesGiven,
    flaggedStudents,
  };
}

function attendanceAverage(
  status: DashboardDataStatus,
  averagePercent: number | null,
  inPeriod: boolean,
): AttendanceAverage {
  if (status === 'NO_DATA') {
    return { kind: inPeriod ? 'noClassesInPeriod' : 'noData' };
  }
  if (status === 'INSUFFICIENT_SAMPLE') {
    return { kind: 'insufficientSample' };
  }
  return typeof averagePercent === 'number'
    ? { kind: 'value', percent: averagePercent }
    : { kind: 'unavailable' };
}

/**
 * @param instant moment a service read its numbers, as ISO-8601
 * @param format regional formatter backed by the active system settings
 * @returns the moment written for the language, or an empty text when it is missing or invalid
 */
export function formatGeneratedAt(
  instant: string | undefined,
  format: Pick<RegionalFormatService, 'dateTime'>,
): string {
  const date = instant ? new Date(instant) : null;
  if (!date || Number.isNaN(date.getTime())) {
    return '';
  }
  return format.dateTime(instant);
}

/**
 * @param period days a service says it applied, `YYYY-MM-DD`
 * @param locale BCP 47 tag of the active language
 * @returns both days written for the language, ready to interpolate as `from` and `to`
 */
export function formatPeriodDays(
  period: SummaryPeriod,
  locale: string,
): { from: string; to: string } {
  return {
    from: formatDayText(period.from, locale, PERIOD_DAY),
    to: formatDayText(period.to, locale, PERIOD_DAY),
  };
}

/**
 * @param percent value from 0 to 100, as the backend sends it: it is divided here only because
 *   `Intl` multiplies by 100 again in the percent style
 * @param locale BCP 47 tag of the active language
 * @returns the percent with at most one decimal, in the format of the language
 */
export function formatPercent(percent: number, locale: string): string {
  return new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 }).format(
    percent / 100,
  );
}
