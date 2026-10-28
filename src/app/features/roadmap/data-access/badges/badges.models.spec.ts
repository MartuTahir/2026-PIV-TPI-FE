import { describe, expect, it } from 'vitest';

import { CRITERIA_WITH_VALUE, CRITERION_LABEL, badgeCategory } from './badges.models';

describe('badge criteria', () => {
  it('labels the streak criterion (HU-73, T-73.6)', () => {
    expect(CRITERION_LABEL.MAX_STREAK).toBe('Racha máxima alcanzada');
  });

  it('requires a value for the streak criterion, as for XP and level', () => {
    expect(CRITERIA_WITH_VALUE.has('MAX_STREAK')).toBe(true);
  });
});

describe('badgeCategory', () => {
  it('puts what the student gathers in progress', () => {
    for (const criterion of ['MIN_XP', 'LEVEL_REACHED', 'MAX_STREAK', 'ZONE_P90'] as const) {
      expect(badgeCategory({ type: 'CROSS_CUTTING', criterion })).toBe('PROGRESS');
    }
  });

  it('puts how the student plays in performance', () => {
    for (const criterion of [
      'SECTION_NO_LIVES_LOST',
      'NODE_NO_RETRIES',
      'LIFE_RECOVERED',
    ] as const) {
      expect(badgeCategory({ type: 'CROSS_CUTTING', criterion })).toBe('PERFORMANCE');
    }
  });

  it('puts the nodes in nodes, as a per-node badge or one without a criterion', () => {
    expect(badgeCategory({ type: 'CROSS_CUTTING', criterion: 'FIRST_ON_NODE' })).toBe('NODES');
    expect(badgeCategory({ type: 'PER_NODE', criterion: 'MIN_XP' })).toBe('NODES');
    expect(badgeCategory({ type: 'CROSS_CUTTING' })).toBe('NODES');
  });
});
