import { I18nParams, I18nPort } from '../../../../core/i18n';
import { RegionalFormatService } from '../../../../core/format';
import { ExperienceModifier, MotorExperienceBreakdown } from './attempt-feedback.models';

const KEY = 'practicalReview.resultSummary';

/** What one line of the breakdown stands for. */
export type ExperienceLineKind = 'base' | 'item' | 'adjustment' | 'streak-boost' | 'streak-bonus';

/** One line of "where the XP comes from": its text, already translated, and its signed XP. */
export interface ExperienceLine {
  kind: ExperienceLineKind;
  label: string;
  /** XP the line adds (negative when it takes some away). */
  xp: number;
}

/** Order Motor applies the modifiers in, which is the order the lines are shown in. */
const MODIFIER_ORDER: readonly ExperienceModifier['type'][] = [
  'AI_ADJUSTMENT',
  'CAP',
  'ITEM_XP_BOOST',
  'DAILY_STREAK_BOOST',
  'CHALLENGE_STREAK_BOOST',
  'DAILY_GOAL',
  'DAILY_STREAK',
  'CHALLENGE_STREAK',
];

/**
 * Turns Motor's experience breakdown into the lines that tell where the XP comes from: the base
 * row, then each modifier in Motor's order. Modifiers that moved no XP are left out, except the
 * streak bonuses, whose sentence also tells the coins they gave.
 * @param breakdown   Motor's breakdown of the XP of the attempt
 * @param i18n        translates the sentences
 * @param regional    formats the numbers for the user's region
 * @param baseLabelKey key of the sentence of the base row; the rubric one does not fit a challenge without a rubric
 * @returns the lines, empty when Motor sent no breakdown
 */
export function experienceBreakdownLines(
  breakdown: MotorExperienceBreakdown | null | undefined,
  i18n: I18nPort,
  regional: RegionalFormatService,
  baseLabelKey = `${KEY}.baseExperience`,
): ExperienceLine[] {
  if (!breakdown) return [];
  const t = (key: string, params?: I18nParams): string => i18n.t(`${KEY}.${key}`, params);
  const count = (value: number): string => regional.number(value, '1.0-0');
  const signed = (value: number): string => {
    const formatted = regional.number(value, '1.0-0');
    return value > 0 ? `+${formatted}` : formatted;
  };
  const lines: ExperienceLine[] = [];

  const base = breakdown.rows.find(row => row.rowId === 'base');
  if (base) {
    lines.push({
      kind: 'base',
      label: i18n.t(baseLabelKey, { value: count(base.xpAwarded) }),
      xp: base.xpAwarded,
    });
  }

  const ordered = [...breakdown.modifiers].sort(
    (a, b) => MODIFIER_ORDER.indexOf(a.type) - MODIFIER_ORDER.indexOf(b.type),
  );
  for (const modifier of ordered) {
    const delta = signed(modifier.bonusXp);
    switch (modifier.type) {
      case 'AI_ADJUSTMENT':
        if (modifier.bonusXp === 0) break;
        lines.push({
          kind: 'adjustment',
          label: t('aiAdjustment', { score: count(modifier.aiUsageScore), delta }),
          xp: modifier.bonusXp,
        });
        break;
      case 'CAP':
        if (modifier.bonusXp === 0) break;
        lines.push({
          kind: 'adjustment',
          label: t('capAdjustment', { delta }),
          xp: modifier.bonusXp,
        });
        break;
      case 'ITEM_XP_BOOST':
        if (modifier.bonusXp === 0) break;
        lines.push({
          kind: 'item',
          label: t('xpBoostItem', {
            multiplier: regional.number(modifier.multiplier, '1.0-2'),
            delta,
          }),
          xp: modifier.bonusXp,
        });
        break;
      case 'DAILY_STREAK_BOOST':
      case 'CHALLENGE_STREAK_BOOST': {
        if (modifier.bonusXp === 0) break;
        const daily = modifier.type === 'DAILY_STREAK_BOOST';
        const unit = daily
          ? modifier.streakLength === 1
            ? 'streakDayOne'
            : 'streakDayOther'
          : modifier.streakLength === 1
            ? 'streakChallengeOne'
            : 'streakChallengeOther';
        lines.push({
          kind: 'streak-boost',
          label: t(daily ? 'streakDailyBoost' : 'streakChallengeBoost', {
            count: count(modifier.streakLength),
            percent: regional.number(modifier.boostPercent, '1.0-2'),
            unit: t(unit),
          }),
          xp: modifier.bonusXp,
        });
        break;
      }
      case 'DAILY_GOAL':
      case 'DAILY_STREAK':
      case 'CHALLENGE_STREAK': {
        const key =
          modifier.type === 'DAILY_GOAL'
            ? 'dailyGoalBonus'
            : modifier.type === 'DAILY_STREAK'
              ? 'dailyStreakBonus'
              : 'challengeStreakBonus';
        lines.push({
          kind: 'streak-bonus',
          label: t(key, {
            count: count(modifier.streakLength),
            delta,
            coins: count(modifier.bonusCoins),
          }),
          xp: modifier.bonusXp,
        });
        break;
      }
    }
  }
  return lines;
}
