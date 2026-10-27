import { describe, expect, it } from 'vitest';

import {
  CRITERIA_WITH_VALUE,
  CRITERION_LABEL,
  describeBadge,
  isBuiltDescription,
} from './badges.models';

describe('badge criteria', () => {
  it('labels the streak criterion (HU-73, T-73.6)', () => {
    expect(CRITERION_LABEL.MAX_STREAK).toBe('Racha máxima alcanzada');
  });

  it('requires a value for the streak criterion, as for XP and level', () => {
    expect(CRITERIA_WITH_VALUE.has('MAX_STREAK')).toBe(true);
  });
});

describe('built badge descriptions', () => {
  it('tells a description built from the rule (or none) from one a teacher wrote', () => {
    const rule = { type: 'CROSS_CUTTING', criterion: 'MIN_XP', valueCriterion: 500 } as const;

    expect(isBuiltDescription({ ...rule, description: describeBadge(rule) })).toBe(true);
    expect(isBuiltDescription({ ...rule, description: '  ' })).toBe(true);
    expect(isBuiltDescription({ ...rule, description: 'Juntá 500 XP antes del parcial.' })).toBe(
      false,
    );
    expect(
      isBuiltDescription({ type: 'PER_NODE', description: describeBadge({ type: 'PER_NODE' }) }),
    ).toBe(true);
  });
});
