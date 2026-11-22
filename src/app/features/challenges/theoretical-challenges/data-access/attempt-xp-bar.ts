import { RegionalFormatService } from '../../../../core/format';
import { I18nPort } from '../../../../core/i18n';
import {
  ExperienceLine,
  experienceBreakdownLines,
} from '../../data-access/experience-breakdown-lines';
import { MotorExperienceBreakdown } from '../../practical-review/data-access/attempt-feedback.models';
import {
  buildOutcomeBoosts,
  formatOutcomeXp,
  formatSignedOutcomeXp,
} from '../../practical-review/data-access/xp-bar.rules';
import { breakdownColor } from '../../practical-review/ui/result-breakdown/breakdown-colors';
import {
  XpBarGroup,
  XpBarPenalty,
  XpBarSegment,
} from '../../practical-review/ui/xp-bar/xp-bar.component';

/** What the shared XP bar needs to draw where the XP of a theoretical attempt comes from. */
export interface AttemptXpBar {
  readonly segments: readonly XpBarSegment[];
  readonly groups: readonly XpBarGroup[];
  /** The XP the attempt took back (a lower net after a rectification), drawn as the last part. */
  readonly penalty: XpBarPenalty | null;
  readonly ariaLabel: string;
}

/** The lines that stand for something the student added to the base XP (items, streaks). */
const BOOST_KINDS: ReadonlySet<ExperienceLine['kind']> = new Set([
  'item',
  'streak-boost',
  'streak-bonus',
]);

/** The boost of the practical bar that names each modifier, so both bars call it the same. */
const BOOST_IDS: Readonly<Record<string, string>> = {
  ITEM_XP_BOOST: 'item-xp-boost',
  DAILY_STREAK_BOOST: 'daily-streak',
  CHALLENGE_STREAK_BOOST: 'challenge-streak',
};

const BAR_KEY = 'practicalReview.outcome.bar';

/**
 * The stacked XP bar of the summary of a theoretical attempt, in the model of the practical one:
 * the XP of the grade first, then each boost in gold, and what a rectification took back as a last
 * part. Without Motor's breakdown the XP is one "by the grade" part.
 * @param params.experience the XP the attempt gave
 * @param params.breakdown  Motor's breakdown of that XP, when it sent one
 * @param params.i18n       translates the names
 * @param params.regional   formats the numbers for the user's region
 * @returns the bar, or null when there is no XP to draw
 */
export function attemptXpBar(params: {
  experience: number;
  breakdown: MotorExperienceBreakdown | null | undefined;
  i18n: I18nPort;
  regional: RegionalFormatService;
}): AttemptXpBar | null {
  const { experience, breakdown, i18n, regional } = params;
  let lines = experienceBreakdownLines(breakdown, i18n, regional, {
    baseLabelKey: 'attemptResult.reward.xpBase',
  });
  if (lines.length === 0 && experience > 0) {
    lines = [
      { id: 'base', kind: 'base', label: i18n.t('attemptResult.reward.xpBase'), xp: experience },
    ];
  }
  const boostNames = new Map(
    buildOutcomeBoosts(breakdown ?? null, i18n, regional, true).map(boost => [
      boost.id,
      boost.name,
    ]),
  );

  const segments: XpBarSegment[] = [];
  let plain = 0;
  for (const line of lines) {
    if (line.xp <= 0) continue;
    const striped = BOOST_KINDS.has(line.kind);
    segments.push({
      id: line.id,
      name: boostNames.get(BOOST_IDS[line.id] ?? '') ?? line.label,
      xp: line.xp,
      xpText: formatOutcomeXp(regional, line.xp),
      color: striped ? 'var(--accent-gold)' : breakdownColor(plain++),
      striped,
    });
  }
  if (segments.length === 0) return null;

  const taken = lines.filter(line => line.xp < 0).reduce((sum, line) => sum + line.xp, 0);
  const penaltyName = i18n.t(`${BAR_KEY}.penalties`);
  const penalty: XpBarPenalty | null =
    taken < 0
      ? { xp: Math.abs(taken), name: penaltyName, xpText: formatSignedOutcomeXp(regional, taken) }
      : null;

  const groups: XpBarGroup[] = [];
  const plainSegments = segments.filter(segment => !segment.striped);
  const boostSegments = segments.filter(segment => segment.striped);
  if (plainSegments.length > 0) {
    const sum = plainSegments.reduce((acc, segment) => acc + segment.xp, 0);
    groups.push({
      key: 'criteria',
      label: i18n.t('attemptResult.reward.xpBase'),
      xp: sum,
      xpText: formatOutcomeXp(regional, sum),
    });
  }
  if (boostSegments.length > 0) {
    const sum = boostSegments.reduce((acc, segment) => acc + segment.xp, 0);
    groups.push({
      key: 'boosts',
      label: i18n.t(`${BAR_KEY}.boosts`),
      xp: sum,
      xpText: `+${formatOutcomeXp(regional, sum)}`,
    });
  }
  if (penalty) {
    groups.push({
      key: 'adjustments',
      label: penaltyName,
      xp: taken,
      xpText: formatSignedOutcomeXp(regional, taken),
    });
  }

  const parts = segments.map(
    segment => `${segment.name}: ${segment.striped ? '+' : ''}${segment.xpText} XP`,
  );
  if (penalty) parts.push(`${penaltyName}: ${penalty.xpText} XP`);
  parts.push(i18n.t(`${BAR_KEY}.total`, { value: formatOutcomeXp(regional, experience) }));
  return {
    segments,
    groups,
    penalty,
    ariaLabel: i18n.t(`${BAR_KEY}.aria`, { parts: parts.join('. ') }),
  };
}
