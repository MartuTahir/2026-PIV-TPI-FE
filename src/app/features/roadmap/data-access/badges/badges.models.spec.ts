import { describe, expect, it } from 'vitest';

import { CRITERIA_WITH_VALUE, CRITERION_LABEL } from './badges.models';

describe('badge criteria', () => {
  it('labels the streak criterion (HU-73, T-73.6)', () => {
    expect(CRITERION_LABEL.MAX_STREAK).toBe('Racha máxima alcanzada');
  });

  it('requires a value for the streak criterion, as for XP and level', () => {
    expect(CRITERIA_WITH_VALUE.has('MAX_STREAK')).toBe(true);
  });
});
