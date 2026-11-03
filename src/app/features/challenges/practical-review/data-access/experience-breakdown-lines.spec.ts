import { TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { RegionalFormatService } from '../../../../core/format';
import { I18nPort } from '../../../../core/i18n';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { MotorExperienceBreakdown } from './attempt-feedback.models';
import { ExperienceLine, experienceBreakdownLines } from './experience-breakdown-lines';

const breakdown = (
  modifiers: MotorExperienceBreakdown['modifiers'],
  base = 85,
): MotorExperienceBreakdown => ({
  totalAwarded: 139,
  rows: [{ rowId: 'base', xpAwarded: base }],
  modifiers,
});

describe('experienceBreakdownLines', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
  });

  const lines = (value: MotorExperienceBreakdown | null | undefined): ExperienceLine[] => {
    return experienceBreakdownLines(
      value,
      TestBed.inject(I18nPort),
      TestBed.inject(RegionalFormatService),
      'attemptResult.reward.xpBase',
    );
  };

  it('is empty without a breakdown', () => {
    expect(lines(null)).toEqual([]);
    expect(lines(undefined)).toEqual([]);
  });

  it('starts with the base row and follows the order of Motor', () => {
    const result = lines(
      breakdown([
        { type: 'DAILY_STREAK', bonusXp: 5, streakLength: 7, bonusCoins: 20 },
        { type: 'DAILY_GOAL', bonusXp: 50, streakLength: 3, bonusCoins: 100 },
        { type: 'DAILY_STREAK_BOOST', bonusXp: 4, streakLength: 10, boostPercent: 5 },
        { type: 'ITEM_XP_BOOST', effect: 'BOOST_XP', multiplier: 2, bonusXp: 10 },
        { type: 'CAP', bonusXp: -3 },
      ]),
    );

    expect(result.map(line => line.kind)).toEqual([
      'base',
      'adjustment',
      'item',
      'streak-boost',
      'streak-bonus',
      'streak-bonus',
    ]);
    expect(result.map(line => line.xp)).toEqual([85, -3, 10, 4, 50, 5]);
  });

  it('leaves out the modifiers that moved no XP but keeps the bonuses that gave coins', () => {
    const result = lines(
      breakdown([
        { type: 'CAP', bonusXp: 0 },
        { type: 'AI_ADJUSTMENT', aiUsageScore: 40, bonusXp: 0 },
        { type: 'ITEM_XP_BOOST', effect: 'BOOST_XP', multiplier: 2, bonusXp: 0 },
        { type: 'DAILY_STREAK_BOOST', bonusXp: 0, streakLength: 2, boostPercent: 1 },
        { type: 'DAILY_GOAL', bonusXp: 0, streakLength: 3, bonusCoins: 100 },
      ]),
    );

    expect(result.map(line => line.kind)).toEqual(['base', 'streak-bonus']);
    expect(result[1].label).toContain('100');
  });

  it('writes the unit of a streak in singular and plural', () => {
    const one = lines(
      breakdown([
        { type: 'DAILY_STREAK_BOOST', bonusXp: 1, streakLength: 1, boostPercent: 5 },
        { type: 'CHALLENGE_STREAK_BOOST', bonusXp: 1, streakLength: 1, boostPercent: 5 },
      ]),
    );
    const many = lines(
      breakdown([
        { type: 'DAILY_STREAK_BOOST', bonusXp: 1, streakLength: 10, boostPercent: 5 },
        { type: 'CHALLENGE_STREAK_BOOST', bonusXp: 1, streakLength: 4, boostPercent: 5 },
      ]),
    );

    expect(one[1].label).toContain('1 día ');
    expect(one[2].label).toContain('1 desafío ');
    expect(many[1].label).toContain('10 días');
    expect(many[2].label).toContain('4 desafíos');
  });

  it('formats the numbers with the region and signs the XP in the text', () => {
    const result = lines(
      breakdown([{ type: 'DAILY_STREAK_BOOST', bonusXp: 4, streakLength: 10, boostPercent: 2.5 }]),
    );

    expect(result[1].label).toContain('2,5');
    expect(result[1].label).toContain('10');
  });

  it('puts the signed XP of a bonus with coins in its sentence', () => {
    const [, bonus] = lines(
      breakdown([{ type: 'DAILY_GOAL', bonusXp: 50, streakLength: 3, bonusCoins: 100 }]),
    );

    expect(bonus.label).toBe('Meta diaria (3): +50 XP, +100 monedas');
  });
});
