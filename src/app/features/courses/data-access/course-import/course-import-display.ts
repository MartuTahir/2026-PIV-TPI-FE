import type { CourseImportViolation } from './course-import.api.models';
import { courseImportServerPath, type CourseImportKeyLanguage } from './course-import.aliases';

export type ImportUnavailableReason = 'notFound' | 'forbidden' | 'server' | 'network' | 'other';

export function importUnavailableReason(status: number): ImportUnavailableReason {
  if (status === 404 || status === 501) return 'notFound';
  if (status === 403) return 'forbidden';
  if (status === 0) return 'network';
  if (status >= 500) return 'server';
  return 'other';
}

function scalarParams(params: CourseImportViolation['params']): Record<string, string | number> {
  return Object.fromEntries(
    Object.entries(params ?? {}).filter(
      ([, value]) => typeof value === 'string' || typeof value === 'number',
    ),
  );
}

/** Maps import violations' parameters to the keys the person used in their document. */
export function violationParams(
  violation: CourseImportViolation,
  languages: Readonly<Record<string, CourseImportKeyLanguage>>,
): Record<string, string | number> {
  const params = scalarParams(violation.params);
  const duplicateOf = params['duplicate_of'];
  if (violation.code === 'COURSE_IMPORT_DUPLICATE_OPTION' && typeof duplicateOf === 'number') {
    return { ...params, duplicateOf: duplicateOf + 1 };
  }
  const field = params['field'];
  if (typeof field !== 'string') return params;
  const cut = violation.path.lastIndexOf('.');
  const related = cut === -1 ? field : `${violation.path.slice(0, cut)}.${field}`;
  return { ...params, field: courseImportServerPath(related, languages) };
}

/** Year of an ISO start date (YYYY-MM-DD), or the current year when there is none yet. */
export function cohortYear(startDate: string): number {
  const year = Number(startDate.slice(0, 4));
  return Number.isInteger(year) && year > 0 ? year : new Date().getFullYear();
}
