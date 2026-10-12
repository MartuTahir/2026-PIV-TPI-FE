import { HttpErrorResponse } from '@angular/common/http';

/** Reason returned in the `code` field when a cohort cannot be archived (409). */
export type CohortArchiveConflictCode =
  | 'COHORT_NOT_ACTIVE'
  | 'PENDING_ENROLLMENTS'
  | 'MISSING_FINAL_ACADEMIC_STATUS'
  | 'PENDING_BLOCKING_QUIZZES'
  | 'OPEN_CHALLENGE_ATTEMPTS';

const CONFLICT_CODES: readonly CohortArchiveConflictCode[] = [
  'COHORT_NOT_ACTIVE',
  'PENDING_ENROLLMENTS',
  'MISSING_FINAL_ACADEMIC_STATUS',
  'PENDING_BLOCKING_QUIZZES',
  'OPEN_CHALLENGE_ATTEMPTS',
];

function isConflictCode(value: unknown): value is CohortArchiveConflictCode {
  return typeof value === 'string' && (CONFLICT_CODES as readonly string[]).includes(value);
}

/** Maps a failed archive request to the i18n key of a message the user can act on. */
export function archiveErrorKey(error: HttpErrorResponse): string {
  const body: unknown = error.error;
  const code = typeof body === 'object' && body !== null && 'code' in body ? body.code : null;

  if (error.status === 409 && isConflictCode(code)) {
    return `courses.archiveErrors.${code}`;
  }
  switch (error.status) {
    case 403:
      return 'courses.archiveErrors.forbidden';
    case 404:
      return 'courses.archiveErrors.notFound';
    case 409:
      return 'courses.archiveErrors.conflict';
    case 503:
      return 'courses.archiveErrors.unavailable';
    default:
      return 'courses.archiveErrors.generic';
  }
}

/** Formats a date as `YYYY-MM-DD` in the local time zone, the format of `endDate`. */
export function toLocalIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** True while the course is still running: the end date has not passed yet. */
export function endsAfter(endDate: string | undefined, today: string): boolean {
  return !!endDate && endDate >= today;
}
