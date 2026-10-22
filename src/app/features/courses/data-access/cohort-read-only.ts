import { CohortStatus } from './course-cohort.models';

/**
 * i18n key of why the cohort settings cannot be edited, or an empty string when they can.
 * An archived cohort is frozen for everyone; otherwise it depends on the write access.
 */
export function cohortReadOnlyReasonKey(
  status: CohortStatus | undefined,
  canWrite: boolean,
): string {
  if (status === 'ARCHIVED') return 'courses.settings.readOnlyArchived';
  if (!canWrite) return 'courses.settings.readOnlyAccess';
  return '';
}
