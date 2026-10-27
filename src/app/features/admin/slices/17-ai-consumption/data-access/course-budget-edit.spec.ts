import { describe, expect, it } from 'vitest';

import type {
  AdminCourseBudgetSnapshot,
  AdminCourseCreditPool,
} from './admin-course-budget.models';
import {
  courseBudgetChanged,
  courseBudgetReadsMatch,
  normalizeCourseBudgetUsd,
} from './course-budget-edit';

describe('course budget exact input', () => {
  it.each([
    ['0', '0.0000'],
    [' 15.25 ', '15.2500'],
    ['99999999.9999', '99999999.9999'],
    ['00010.0000', '10.0000'],
    ['0.0001', '0.0001'],
  ])('normalizes %s exactly', (value, expected) => {
    expect(normalizeCourseBudgetUsd(value)).toBe(expected);
  });
  it.each([
    '',
    ' ',
    '-1',
    '100000000',
    '1.00001',
    '1e2',
    '1,25',
    'NaN',
    '.5',
    '1.',
    undefined,
    null,
    10,
  ])('rejects invalid input %s', value => expect(normalizeCourseBudgetUsd(value)).toBeNull());
  it('detects an observable revision change even if the same total was restored', () => {
    expect(
      courseBudgetChanged({ totalUsd: '10', version: 1 }, { totalUsd: '10.0000', version: 1 }),
    ).toBe(false);
    expect(
      courseBudgetChanged({ totalUsd: '10', version: 1 }, { totalUsd: '10', version: 3 }),
    ).toBe(true);
    expect(
      courseBudgetChanged({ totalUsd: '10', version: 1 }, { totalUsd: '11', version: 1 }),
    ).toBe(true);
  });
  it('rejects missing, mixed-cohort or incompatible reads without inventing zero', () => {
    const budget = {
      courseCohortId: 'c',
      totalUsd: '10.0000',
      version: 1,
    } as AdminCourseBudgetSnapshot;
    const pool = {
      courseCohortId: 'c',
      version: 1,
      configured: true,
      unit: 'CREDITS',
      policyVersion: 'CREDITS_V1',
      total: { credits: '1000000', exactCredits: '1000000.000' },
      available: { credits: '-1', exactCredits: '-0.100' },
      distributableCredits: '0',
    } as AdminCourseCreditPool;
    expect(courseBudgetReadsMatch('c', budget, pool)).toBe(true);
    expect(courseBudgetReadsMatch('c', undefined, pool)).toBe(false);
    expect(courseBudgetReadsMatch('other', budget, pool)).toBe(false);
    expect(courseBudgetReadsMatch('c', budget, { ...pool, version: 2 })).toBe(false);
    expect(courseBudgetReadsMatch('c', budget, { ...pool, configured: false })).toBe(false);
    expect(courseBudgetReadsMatch('c', budget, { ...pool, distributableCredits: '-10' })).toBe(
      false,
    );
  });
});
