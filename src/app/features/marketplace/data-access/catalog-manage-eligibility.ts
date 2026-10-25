import { CohortRole, CourseCohortItem } from '../../courses/data-access/course-cohort.models';

/** Reason a cohort's catalog cannot be managed by the current professor. */
export type CatalogManageBlock = 'ARCHIVED' | 'READ_ONLY';

/**
 * Whether the current professor may manage a cohort's catalog vitrina.
 * ARCHIVED takes precedence over READ_ONLY when both apply.
 */
export type CatalogManageEligibility =
  { readonly canManage: true } | { readonly canManage: false; readonly reason: CatalogManageBlock };

/** Dictionary key of the label shown next to a blocked cohort card instead of the manage action. */
export const CATALOG_MANAGE_BLOCK_KEYS: Record<CatalogManageBlock, string> = {
  ARCHIVED: 'marketplace.misc.vitrina.block.ARCHIVED',
  READ_ONLY: 'marketplace.misc.vitrina.block.READ_ONLY',
};

/** Whether Courses closed the cohort: its market is read-only. The single definition of "closed". */
export function isCohortClosed(cohort: Pick<CourseCohortItem, 'status'>): boolean {
  return cohort.status === 'ARCHIVED';
}

/**
 * Pure eligibility rule: a cohort can be managed unless it is archived or the
 * professor only holds read-only access. ARCHIVED is checked first, so an
 * archived + read-only cohort reports ARCHIVED.
 */
export function catalogManageEligibility(
  cohort: Pick<CourseCohortItem, 'status' | 'professorRole'>,
): CatalogManageEligibility {
  if (isCohortClosed(cohort)) {
    return { canManage: false, reason: 'ARCHIVED' };
  }
  if (cohort.professorRole === CohortRole.ReadOnlyProfessor) {
    return { canManage: false, reason: 'READ_ONLY' };
  }
  return { canManage: true };
}

/**
 * Formats a cohort's start/end period as `DD/MM/YYYY — DD/MM/YYYY` (the order of the
 * parts follows `locale`). The date is read from the string and formatted in UTC, never in
 * local time, because date-only ISO strings parse as UTC and would shift by a day in UTC-3.
 */
export function formatCohortPeriod(startDate: string, endDate: string, locale = 'es-AR'): string {
  const start = formatDate(startDate, locale);
  const end = formatDate(endDate, locale);
  if (start === '—' && end === '—') {
    return '—';
  }
  return `${start} — ${end}`;
}

function formatDate(dateStr: string, locale: string): string {
  if (!dateStr) return '—';
  // Datetime strings (`2027-03-01T00:00:00`) carry the date in their first 10 characters.
  const parts = dateStr.slice(0, 10).split('-');
  if (parts.length === 3) {
    const [year, month, day] = parts.map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (Number.isNaN(date.getTime())) return dateStr;
    return date.toLocaleDateString(locale, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone: 'UTC',
    });
  }
  return dateStr;
}
