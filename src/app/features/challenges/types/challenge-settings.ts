/**
 * Configurable behavior of a challenge version (G09-HU37), as the engine
 * accepts and returns it. The case converter interceptor keeps the wire
 * snake_case in sync with these camelCase names.
 */
export type ChallengeLatePolicy = 'ACCEPT' | 'ACCEPT_WITH_PENALTY' | 'REJECT';
export type ChallengeTimeLimitAction = 'SUBMIT' | 'CLOSE' | 'MARK_LATE';
export type ChallengeGradingMode = 'AUTOMATIC' | 'MANUAL' | 'MIXED';
export type ChallengeScoreRounding = 'HALF_UP' | 'DOWN' | 'NONE';
export type ChallengeCountedAttempt = 'BEST' | 'LAST' | 'FIRST_PASSED';
export type ChallengeLifeAtStakePolicy = 'NEVER' | 'LAST_ATTEMPT' | 'EVERY_ATTEMPT';
export type ChallengeResultsVisibility = 'ON_CORRECTION' | 'AFTER_CLOSE';

export interface ChallengeSettings {
  /** First instant when attempts may open, with time zone; null when always open. */
  opensAt: string | null;
  /** Last instant when attempts may open, with time zone; null when never closing. */
  closesAt: string | null;
  latePolicy: ChallengeLatePolicy;
  /** 1 to 100; only with ACCEPT_WITH_PENALTY. */
  latePenaltyPercent: number | null;
  /** 1 to 10080 minutes; null when unlimited. */
  timeLimitMinutes: number | null;
  onTimeLimit: ChallengeTimeLimitAction | null;
  /** 0 to 10080 minutes. */
  cooldownMinutes: number;
  gradingMode: ChallengeGradingMode;
  /** Top of the score scale, 1 to 1000. */
  maxScore: number;
  thresholdInclusive: boolean;
  scoreRounding: ChallengeScoreRounding;
  countedAttempt: ChallengeCountedAttempt;
  /** 0 to 100. */
  retryPenaltyPercent: number;
  /** null keeps the engine default. */
  coins: number | null;
  /** 0.00 to 10.00; null keeps PAR-01 as is. */
  xpMultiplier: number | null;
  qualityVariationEnabled: boolean;
  aiAdjustmentEnabled: boolean;
  itemsAllowed: boolean;
  allowedItemEffects: string[];
  /** 0 to 20; null means no limit. */
  maxItemsPerAttempt: number | null;
  lifeAtStakePolicy: ChallengeLifeAtStakePolicy;
  recoveryAllowed: boolean;
  llmAllowed: boolean;
  /** PAR-02 complexity; only with llmAllowed. */
  llmComplexity: string | null;
  visibleBeforeOpen: boolean;
  resultsVisibility: ChallengeResultsVisibility;
}

/** Engine defaults, mirrored so a new challenge can start from them. */
export const CHALLENGE_SETTINGS_DEFAULTS: ChallengeSettings = {
  opensAt: null,
  closesAt: null,
  latePolicy: 'ACCEPT',
  latePenaltyPercent: null,
  timeLimitMinutes: null,
  onTimeLimit: null,
  cooldownMinutes: 0,
  gradingMode: 'AUTOMATIC',
  maxScore: 100,
  thresholdInclusive: false,
  scoreRounding: 'HALF_UP',
  countedAttempt: 'BEST',
  retryPenaltyPercent: 0,
  coins: null,
  xpMultiplier: null,
  qualityVariationEnabled: true,
  aiAdjustmentEnabled: true,
  itemsAllowed: true,
  allowedItemEffects: [],
  maxItemsPerAttempt: null,
  lifeAtStakePolicy: 'LAST_ATTEMPT',
  recoveryAllowed: true,
  llmAllowed: true,
  llmComplexity: null,
  visibleBeforeOpen: true,
  resultsVisibility: 'ON_CORRECTION',
};

/**
 * Settings in force for a version, falling back to the engine defaults.
 *
 * The spread also keeps options the engine may add later: the form spreads the
 * loaded object on every edit, so a PUT never resets a setting this client does
 * not know about yet (the engine replaces the whole block when `settings` is sent).
 */
export function resolveChallengeSettings(
  settings: ChallengeSettings | undefined,
): ChallengeSettings {
  return { ...CHALLENGE_SETTINGS_DEFAULTS, ...settings };
}
