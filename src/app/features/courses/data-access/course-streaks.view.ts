import { CohortStreakSettings, CourseStreakProgress, StreakReward } from './course-streaks.models';

export const STREAK_GROUPS = ['dailyGoal', 'dailyStreak', 'challengeStreak'] as const;
export const MAX_STREAK_LENGTH = 100;
export type StreakSettingsGroup = (typeof STREAK_GROUPS)[number];
export type StreakNumericField =
  | 'targetChallenges'
  | 'minDays'
  | 'minChallenges'
  | 'bonusXp'
  | 'bonusCoins'
  | 'boostEveryDays'
  | 'boostEveryChallenges'
  | 'boostStepPercent'
  | 'boostMaxPercent';

export const STREAK_FIELDS: Record<StreakSettingsGroup, readonly StreakNumericField[]> = {
  dailyGoal: ['targetChallenges', 'bonusXp', 'bonusCoins'],
  dailyStreak: [
    'minDays',
    'bonusXp',
    'bonusCoins',
    'boostEveryDays',
    'boostStepPercent',
    'boostMaxPercent',
  ],
  challengeStreak: [
    'minChallenges',
    'bonusXp',
    'bonusCoins',
    'boostEveryChallenges',
    'boostStepPercent',
    'boostMaxPercent',
  ],
};

const POSITIVE_FIELDS: readonly StreakNumericField[] = [
  'targetChallenges',
  'minDays',
  'minChallenges',
  'boostEveryDays',
  'boostEveryChallenges',
];

export function streakFieldMinimum(field: StreakNumericField): number {
  return POSITIVE_FIELDS.includes(field) ? 1 : 0;
}

export function streakFieldMaximum(field: StreakNumericField): number | undefined {
  return ['minDays', 'minChallenges', 'boostEveryDays', 'boostEveryChallenges'].includes(field)
    ? MAX_STREAK_LENGTH
    : undefined;
}

/** Keep empty numeric inputs empty until validation, rather than silently converting them to zero. */
export interface StreakSettingsDraft {
  timezone: string;
  dayRule: string;
  groups: Record<
    StreakSettingsGroup,
    { enabled: boolean; values: Partial<Record<StreakNumericField, string>> }
  >;
}

export function streakSettingsDraft(settings: CohortStreakSettings): StreakSettingsDraft {
  const groupDraft = (
    group: StreakSettingsGroup,
  ): StreakSettingsDraft['groups'][StreakSettingsGroup] => {
    const source: Partial<Record<StreakNumericField, number>> = settings[group];
    const values: Partial<Record<StreakNumericField, string>> = {};
    for (const field of STREAK_FIELDS[group]) values[field] = String(source[field]);
    return { enabled: settings[group].enabled, values };
  };
  return {
    timezone: settings.timezone,
    dayRule: settings.dailyStreak.dayRule,
    groups: {
      dailyGoal: groupDraft('dailyGoal'),
      dailyStreak: groupDraft('dailyStreak'),
      challengeStreak: groupDraft('challengeStreak'),
    },
  };
}

export function isIanaTimezone(value: string): boolean {
  if (!value || /^[+-]/.test(value)) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** Error keys are field paths, matching the camelCase backend validation fields. */
export function streakSettingsErrors(draft: StreakSettingsDraft): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!isIanaTimezone(draft.timezone)) errors['timezone'] = 'courses.streaks.validation.timezone';
  if (draft.dayRule !== 'ANY_PASSED' && draft.dayRule !== 'DAILY_GOAL') {
    errors['dailyStreak.dayRule'] = 'courses.streaks.validation.dayRule';
  }
  for (const group of STREAK_GROUPS) {
    for (const field of STREAK_FIELDS[group]) {
      const raw = draft.groups[group].values[field] ?? '';
      const normalized = raw.trim();
      const number = Number(normalized);
      const minimum = streakFieldMinimum(field);
      const maximum = streakFieldMaximum(field);
      if (
        !/^\d+$/.test(normalized) ||
        !Number.isSafeInteger(number) ||
        number < minimum ||
        (maximum !== undefined && number > maximum)
      ) {
        errors[`${group}.${field}`] =
          maximum !== undefined && number > maximum
            ? 'courses.streaks.validation.maximum'
            : minimum === 1
              ? 'courses.streaks.validation.positive'
              : 'courses.streaks.validation.nonNegative';
      }
    }
  }
  return errors;
}

/** A complete PUT body is produced only after every field, including disabled groups, is valid. */
export function streakSettingsPayload(draft: StreakSettingsDraft): CohortStreakSettings | null {
  if (Object.keys(streakSettingsErrors(draft)).length) return null;
  const value = (group: StreakSettingsGroup, field: StreakNumericField): number =>
    Number(draft.groups[group].values[field]);
  const reward = (group: StreakSettingsGroup): StreakReward => ({
    enabled: draft.groups[group].enabled,
    bonusXp: value(group, 'bonusXp'),
    bonusCoins: value(group, 'bonusCoins'),
  });
  return {
    timezone: draft.timezone,
    dailyGoal: { ...reward('dailyGoal'), targetChallenges: value('dailyGoal', 'targetChallenges') },
    dailyStreak: {
      ...reward('dailyStreak'),
      dayRule: draft.dayRule === 'DAILY_GOAL' ? 'DAILY_GOAL' : 'ANY_PASSED',
      minDays: value('dailyStreak', 'minDays'),
      boostEveryDays: value('dailyStreak', 'boostEveryDays'),
      boostStepPercent: value('dailyStreak', 'boostStepPercent'),
      boostMaxPercent: value('dailyStreak', 'boostMaxPercent'),
    },
    challengeStreak: {
      ...reward('challengeStreak'),
      minChallenges: value('challengeStreak', 'minChallenges'),
      boostEveryChallenges: value('challengeStreak', 'boostEveryChallenges'),
      boostStepPercent: value('challengeStreak', 'boostStepPercent'),
      boostMaxPercent: value('challengeStreak', 'boostMaxPercent'),
    },
  };
}

export interface StreakProgressBlock {
  kind: 'dailyGoal' | 'daily' | 'challenges';
  count: number;
  target: number;
  claimedToday: boolean | null;
  dayRule: string | null;
  boostPercent: number | null;
  nextBoostAt: number | null;
  bonusXp: number;
  bonusCoins: number;
}

/** Engine streaks are separate from Roadmap's currentStreak/maxStreak. */
export function courseStreakBlocks(
  progress: CourseStreakProgress | undefined,
): StreakProgressBlock[] {
  if (!progress) return [];
  const blocks: StreakProgressBlock[] = [];
  if (progress.dailyGoal.enabled) {
    const goal = progress.dailyGoal;
    blocks.push({
      kind: 'dailyGoal',
      count: goal.passedToday,
      target: goal.target,
      claimedToday: goal.claimedToday,
      dayRule: null,
      boostPercent: null,
      nextBoostAt: null,
      bonusXp: goal.bonusXp,
      bonusCoins: goal.bonusCoins,
    });
  }
  if (progress.daily.enabled) {
    const daily = progress.daily;
    blocks.push({
      kind: 'daily',
      count: Math.min(daily.days, MAX_STREAK_LENGTH),
      target: Math.min(daily.minDays, MAX_STREAK_LENGTH),
      claimedToday: daily.claimedToday,
      dayRule: daily.dayRule,
      boostPercent: daily.boostPercent,
      nextBoostAt:
        daily.nextBoostAtDays > 0 ? Math.min(daily.nextBoostAtDays, MAX_STREAK_LENGTH) : null,
      bonusXp: daily.bonusXp,
      bonusCoins: daily.bonusCoins,
    });
  }
  if (progress.challenges.enabled) {
    const challenges = progress.challenges;
    blocks.push({
      kind: 'challenges',
      count: Math.min(challenges.count, MAX_STREAK_LENGTH),
      target: Math.min(challenges.minChallenges, MAX_STREAK_LENGTH),
      claimedToday: null,
      dayRule: null,
      boostPercent: challenges.boostPercent,
      nextBoostAt:
        challenges.nextBoostAtCount > 0
          ? Math.min(challenges.nextBoostAtCount, MAX_STREAK_LENGTH)
          : null,
      bonusXp: challenges.bonusXp,
      bonusCoins: challenges.bonusCoins,
    });
  }
  return blocks;
}
