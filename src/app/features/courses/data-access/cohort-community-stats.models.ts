import { DashboardDataStatus } from './cohort-dashboard.models';

/**
 * Community numbers of one cohort (`GET /community/cohorts/{id}/stats`), as the screen reads them
 * once the case interceptor turned the snake_case body into camelCase. Community answers the DTO
 * itself, without an envelope. A `null` is a number Community could not give, never a zero.
 *
 * - `NO_DATA`: nothing was published yet, so every count is `null`.
 * - `INSUFFICIENT_SAMPLE`: too few answers, so only `medianFirstResponseSeconds` is `null`.
 */
export interface CohortCommunityStats {
  cohortId: string;
  status: DashboardDataStatus;
  /** Moment Community read the numbers (ISO-8601, UTC). */
  generatedAt: string;
  posts: number | null;
  questionsUnanswered: number | null;
  answersValidatedByTeacher: number | null;
  openReports: number | null;
  /** People who posted, answered or commented in the last seven days. */
  activeParticipants7d: number | null;
  medianFirstResponseSeconds: number | null;
}

const STATUSES: readonly DashboardDataStatus[] = ['OK', 'NO_DATA', 'INSUFFICIENT_SAMPLE'];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A count as Community sent it; anything that is not a finite number is a missing value. */
const countOf = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

/**
 * Reads the body of the community stats. The wire key `active_participants_7d` reaches the front
 * as `activeParticipants_7d`, because the case interceptor only turns an underscore followed by a
 * letter; a converter that also handled digits would make it `activeParticipants7d`, so both
 * spellings are accepted and the card cannot go empty because of it.
 *
 * @param raw the body, already in camelCase
 * @returns the numbers of the cohort
 * @throws Error when the body does not name a cohort, a known status and the moment of the read,
 *   so the block shows a failed read instead of numbers it cannot trust
 */
export function parseCohortCommunityStats(raw: unknown): CohortCommunityStats {
  if (!isRecord(raw)) {
    throw new Error('Community stats: the body is not an object');
  }
  const { cohortId, status, generatedAt } = raw;
  if (
    typeof cohortId !== 'string' ||
    typeof generatedAt !== 'string' ||
    !STATUSES.includes(status as DashboardDataStatus)
  ) {
    throw new Error('Community stats: missing cohort, status or moment of the read');
  }
  return {
    cohortId,
    status: status as DashboardDataStatus,
    generatedAt,
    posts: countOf(raw['posts']),
    questionsUnanswered: countOf(raw['questionsUnanswered']),
    answersValidatedByTeacher: countOf(raw['answersValidatedByTeacher']),
    openReports: countOf(raw['openReports']),
    activeParticipants7d: countOf(raw['activeParticipants7d'] ?? raw['activeParticipants_7d']),
    medianFirstResponseSeconds: countOf(raw['medianFirstResponseSeconds']),
  };
}
