import { TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import { RegionalFormatService } from '../../../../core/format';
import { I18nPort } from '../../../../core/i18n';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { MotorExperienceBreakdown } from '../../practical-review/data-access/attempt-feedback.models';
import { AttemptXpBar, attemptXpBar } from './attempt-xp-bar';

describe('attemptXpBar', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
  });

  const bar = (
    experience: number,
    breakdown: MotorExperienceBreakdown | null = null,
  ): AttemptXpBar | null =>
    attemptXpBar({
      experience,
      breakdown,
      i18n: TestBed.inject(I18nPort),
      regional: TestBed.inject(RegionalFormatService),
    });

  it('draws nothing when the attempt gave no XP', () => {
    expect(bar(0)).toBeNull();
  });

  it('draws the XP as one part by the grade when Motor sent no breakdown', () => {
    const result = bar(500);

    expect(result?.segments).toHaveLength(1);
    expect(result?.segments[0]).toMatchObject({ id: 'base', name: 'Por la nota', xp: 500 });
    expect(result?.groups.map(group => group.key)).toEqual(['criteria']);
    expect(result?.penalty).toBeNull();
  });

  it('adds the item boost in gold, named as the practical bar names it', () => {
    const result = bar(110, {
      totalAwarded: 110,
      rows: [{ rowId: 'base', xpAwarded: 100 }],
      modifiers: [{ type: 'ITEM_XP_BOOST', effect: 'BOOST_XP', multiplier: 2, bonusXp: 10 }],
    });

    expect(result?.segments.map(segment => [segment.id, segment.striped])).toEqual([
      ['base', false],
      ['ITEM_XP_BOOST', true],
    ]);
    expect(result?.segments[1].name).toBe('Potenciador de XP');
    expect(result?.groups.map(group => group.key)).toEqual(['criteria', 'boosts']);
  });

  it('draws what a rectification took back as the penalty of the bar', () => {
    const result = bar(87, {
      totalAwarded: 87,
      rows: [{ rowId: 'base', xpAwarded: 100 }],
      modifiers: [{ type: 'CAP', bonusXp: -13 }],
    });

    expect(result?.penalty?.xp).toBe(13);
    expect(result?.groups.map(group => group.key)).toEqual(['criteria', 'adjustments']);
    expect(result?.ariaLabel).toContain('Penalizaciones');
  });
});
