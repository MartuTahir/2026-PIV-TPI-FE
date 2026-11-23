import { describe, expect, it } from 'vitest';

import { sameIds } from './same-ids.util';

describe('sameIds', () => {
  it('sameIds_sameIdsInTheSameOrder_isTrueEvenForAnotherArray', () => {
    // GIVEN / WHEN / THEN
    expect(sameIds(['stu-1', 'stu-2'], ['stu-1', 'stu-2'])).toBe(true);
    expect(sameIds([], [])).toBe(true);
  });

  it('sameIds_anotherIdLengthOrOrder_isFalse', () => {
    // GIVEN / WHEN / THEN
    expect(sameIds(['stu-1', 'stu-2'], ['stu-1', 'stu-3'])).toBe(false);
    expect(sameIds(['stu-1', 'stu-2'], ['stu-1'])).toBe(false);
    expect(sameIds(['stu-1', 'stu-2'], ['stu-2', 'stu-1'])).toBe(false);
  });

  it('sameIds_nullForEveryCourse_onlyEqualsNull', () => {
    // GIVEN / WHEN / THEN
    expect(sameIds(null, null)).toBe(true);
    expect(sameIds(null, [])).toBe(false);
    expect(sameIds(['C-1'], null)).toBe(false);
  });
});
