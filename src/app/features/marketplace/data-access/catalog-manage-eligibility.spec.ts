import { formatIsoDay } from '../../../core/format';
import { spanishI18n } from '../../../core/i18n/i18n-testing';
import { CohortRole, CourseCohortItem } from '../../courses/data-access/course-cohort.models';
import {
  CATALOG_MANAGE_BLOCK_KEYS,
  catalogManageEligibility,
  formatCohortPeriod,
} from './catalog-manage-eligibility';

function cohort(
  overrides: Partial<Pick<CourseCohortItem, 'status' | 'professorRole'>>,
): Pick<CourseCohortItem, 'status' | 'professorRole'> {
  return { status: 'ACTIVE', professorRole: CohortRole.Professor, ...overrides };
}

describe('catalogManageEligibility', () => {
  it('allows an active cohort taught by the professor', () => {
    expect(catalogManageEligibility(cohort({}))).toEqual({ canManage: true });
  });
  it('allows a draft cohort so its catalog can be prepared before it opens', () => {
    expect(catalogManageEligibility(cohort({ status: 'DRAFT' }))).toEqual({ canManage: true });
  });
  it('allows a cohort where the professor is the manager', () => {
    expect(catalogManageEligibility(cohort({ professorRole: CohortRole.Manager }))).toEqual({
      canManage: true,
    });
  });
  it('blocks an archived cohort', () => {
    expect(catalogManageEligibility(cohort({ status: 'ARCHIVED' }))).toEqual({
      canManage: false,
      reason: 'ARCHIVED',
    });
  });
  it('blocks a cohort where the professor is read-only', () => {
    expect(
      catalogManageEligibility(cohort({ professorRole: CohortRole.ReadOnlyProfessor })),
    ).toEqual({ canManage: false, reason: 'READ_ONLY' });
  });
  it('reports ARCHIVED when the cohort is both archived and read-only', () => {
    expect(
      catalogManageEligibility(
        cohort({ status: 'ARCHIVED', professorRole: CohortRole.ReadOnlyProfessor }),
      ),
    ).toEqual({ canManage: false, reason: 'ARCHIVED' });
  });
  it('exposes the label shown for each block reason', () => {
    const i18n = spanishI18n();
    expect(i18n.t(CATALOG_MANAGE_BLOCK_KEYS.ARCHIVED)).toBe('Archivado');
    expect(i18n.t(CATALOG_MANAGE_BLOCK_KEYS.READ_ONLY)).toBe('Solo lectura');
  });
});

describe('formatCohortPeriod', () => {
  const format = (locale: string): { date: (value: string) => string } => ({
    date: (value: string): string => formatIsoDay(value, locale) ?? value,
  });

  it('formats ISO dates as DD/MM/YYYY without shifting the day', () => {
    expect(formatCohortPeriod('2026-03-01', '2026-07-31', format('es-AR'))).toBe(
      '01/03/2026 — 31/07/2026',
    );
  });
  it('follows the locale it is given, still without shifting the day', () => {
    expect(formatCohortPeriod('2026-03-01', '2026-07-31', format('en'))).toBe(
      '03/01/2026 — 07/31/2026',
    );
  });
  it('shows a placeholder for a missing side', () => {
    expect(formatCohortPeriod('2026-03-01', '', format('es-AR'))).toBe('01/03/2026 — —');
  });
  it('collapses to a single placeholder when both dates are missing', () => {
    expect(formatCohortPeriod('', '', format('es-AR'))).toBe('—');
  });
  it('reads the date of a datetime string', () => {
    expect(formatCohortPeriod('2027-03-01T00:00:00', '2027-07-31T23:59:59', format('es-AR'))).toBe(
      '01/03/2027 — 31/07/2027',
    );
  });
});
