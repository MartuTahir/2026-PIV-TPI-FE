import { ChallengeSettings } from './challenge-settings';

export type ChallengeStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type ChallengeType = 'THEORETICAL' | 'PRACTICAL';
export type ChallengeDifficulty = 'BASIC' | 'MEDIUM' | 'ADVANCED';

export type AttemptType = 'NORMAL' | 'LIVES' | 'LLM';

export interface StartAttemptRequest {
  courseId: string;
  nodeId: string;
  attemptType: AttemptType;
}

export interface StartAttemptResponse {
  attemptId: string;
  challengeId: string;
  status: string;
}

/**
 * Individual representation of a Challenge entity.
 */
export interface Challenge {
  id: string; // UUID
  authorId: string; // authoring professor UUID
  type: ChallengeType;
  status: ChallengeStatus;
  incomplete: boolean; // true while the current version has no material yet
  currentVersion: number;
  title: string;
  description: string | null;
  difficulty: ChallengeDifficulty;
  mandatory: boolean;
  retries: number;
  approvalThreshold: number; // within the score scale of the version (settings.maxScore)
  dueDate?: string | null; // submission deadline (LocalDateTime, no time zone)
  opensAt?: string | null; // opening date (LocalDateTime); null opens as soon as it is published
  contentReference?: string | null; // material reference (null while the challenge is incomplete)
  createdAt: string; // ISO-8601 (LocalDateTime)
  settings?: ChallengeSettings;
  /** Active marketplace publication (G09-HU46); `null` while the challenge is not shared. */
  sharingId?: string | null;
  /** ISO-8601 instant of the active marketplace publication, or `null`. */
  sharedAt?: string | null;
}

/**
 * Identity and lifecycle view returned by GET /challenges/{id}.
 * The engine deliberately leaves title, instructions and material out of it.
 */
export interface ChallengeCatalog {
  id: string; // UUID
  status: ChallengeStatus;
  currentVersion: number | null;
  type: ChallengeType;
}

/**
 * Lightweight view of a challenge (`GET /challenges/{id}/summary`): name, lifecycle and attempt
 * rules of its current version. Any teaching role can read it, owner or not, and it never waits on
 * a content service, so the node editor can name a colleague's challenge.
 */
export interface ChallengeSummary {
  challengeId: string; // UUID
  title: string;
  type: ChallengeType;
  status: ChallengeStatus;
  difficulty: ChallengeDifficulty;
  currentVersion: number | null;
  retries: number | null;
  timeLimitMinutes: number | null;
  mandatory: boolean | null;
}

/**
 * Paginated response structure returned by the challenges backend endpoint.
 */
export interface ChallengeResponse {
  content: Challenge[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/**
 * Query parameter filters supported by the GET /api/engine-challenge/challenges endpoint.
 */
export interface ChallengeQueryFilters {
  page?: number;
  size?: number;
  status?: string;
  type?: string;
  difficulty?: string;
  includeArchived?: boolean;
  /** Text matched, ignoring case, against the current title and description. */
  search?: string;
  /** Only mandatory challenges. */
  mandatoryOnly?: boolean;
  /** `true` lists challenges with confirmed content, `false` those without. */
  hasContent?: boolean;
}

/**
 * Payload required to create a new challenge in the engine-challenge microservice.
 */
export interface CreateChallengeRequest {
  title: string;
  description: string;
  type: ChallengeType;
  difficulty: ChallengeDifficulty;
  retries: number;
  approvalThreshold: number;
  /** Optional submission deadline (`YYYY-MM-DDTHH:mm`, no zone); null clears it. */
  dueDate?: string | null;
  /** Optional opening date (`YYYY-MM-DDTHH:mm`, no zone); before it nobody can start the challenge. */
  opensAt?: string | null;
  settings?: ChallengeSettings;
}

/**
 * Payload required to update the status of a challenge in the engine-challenge microservice.
 */
export interface UpdateChallengeStatusRequest {
  status: ChallengeStatus;
  /** Only when publishing a challenge with a future opening date: open it now or keep the date. */
  opening?: ChallengeOpeningMode;
}

/** What publishing does with a future opening date. */
export type ChallengeOpeningMode = 'NOW' | 'SCHEDULED';

/** Opening date of a challenge, as the author reads it (`GET /challenges/{id}/opening`). */
export interface ChallengeOpening {
  opensAt: string | null;
}

export type ChallengeFieldChange =
  | 'TITLE'
  | 'DESCRIPTION'
  | 'DIFFICULTY'
  | 'MANDATORY'
  | 'RETRIES'
  | 'APPROVAL_THRESHOLD'
  | 'DUE_DATE'
  | 'CONTENT_REFERENCE'
  | 'OPENS_AT'
  | 'CLOSES_AT'
  | 'LATE_POLICY'
  | 'LATE_PENALTY_PERCENT'
  | 'TIME_LIMIT_MINUTES'
  | 'ON_TIME_LIMIT'
  | 'COOLDOWN_MINUTES'
  | 'GRADING_MODE'
  | 'MAX_SCORE'
  | 'THRESHOLD_INCLUSIVE'
  | 'SCORE_ROUNDING'
  | 'COUNTED_ATTEMPT'
  | 'RETRY_PENALTY_PERCENT'
  | 'COINS'
  | 'XP_MULTIPLIER'
  | 'QUALITY_VARIATION_ENABLED'
  | 'AI_ADJUSTMENT_ENABLED'
  | 'ITEMS_ALLOWED'
  | 'ALLOWED_ITEM_EFFECTS'
  | 'MAX_ITEMS_PER_ATTEMPT'
  | 'LIFE_AT_STAKE_POLICY'
  | 'RECOVERY_ALLOWED'
  | 'LLM_ALLOWED'
  | 'LLM_COMPLEXITY'
  | 'VISIBLE_BEFORE_OPEN'
  | 'RESULTS_VISIBILITY';

/**
 * Historical version entry of a challenge returned by GET /challenges/{id}/versiones.
 */
export interface ChallengeVersion {
  id: string; // UUID
  versionNumber: number;
  title: string;
  description: string | null;
  difficulty: ChallengeDifficulty;
  mandatory: boolean;
  retries: number;
  approvalThreshold: number;
  dueDate?: string | null;
  contentReference?: string | null;
  changedFields: ChallengeFieldChange[];
  createdBy: string;
  createdAt: string;
  settings?: ChallengeSettings;
}

/**
 * Payload required to update a challenge definition (PUT /api/engine-challenge/challenges/{id}).
 */
export interface UpdateChallengeRequest {
  title: string;
  description: string;
  difficulty: ChallengeDifficulty;
  retries: number;
  approvalThreshold: number;
  dueDate?: string | null;
  /** The edit replaces the opening date: null clears it, so it must always carry the loaded one. */
  opensAt?: string | null;
  settings?: ChallengeSettings;
  baseVersion: number;
}

/**
 * Backoffice parameters the engine applies to what a professor configures
 * (GET /api/engine-challenge/challenges/authoring-parameters).
 */
export interface AuthoringParameters {
  /** PAR-13: highest retries a challenge may allow. */
  maxRetries: number;
  /** PAR-01: base experience by difficulty (easy, medium, hard). */
  xpByDifficulty: Record<string, number>;
  /** PAR-02: experience of a personalized challenge by complexity (low, medium, high). */
  xpByComplexity: Record<string, number>;
  /** PAR-04: quality and resolution-time variation, in percent. */
  qualityVariationPercent: number;
  /** PAR-05: bonus or penalty for the use of AI, in percent. */
  aiAdjustmentPercent: number;
  /** Revision of every parameter, keyed by its PAR code. */
  versions: Record<string, number>;
}
