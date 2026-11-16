import type { StudentKeyPracticeMode } from '../../courses/data-access/student-key-policy.models';

/** Provider an organization admits for a student's own key. */
export interface AssistantKeyProvider {
  readonly provider: string;
  readonly label: string;
}

/** Why the last use of a stored key failed; `null` while the key works. */
export type AssistantKeyFailureReason =
  'STUDENT_KEY_INVALID' | 'STUDENT_KEY_QUOTA' | 'STUDENT_KEY_FAILED';

export type AssistantKeyStatus = 'ACTIVE' | 'FAILING' | 'SUSPENDED';

/** 1 is the primary key, 2 the backup. */
export type AssistantKeyPriority = 1 | 2;

/** A stored key as llm-service returns it: only the mask, never the key. */
export interface AssistantKeyItem {
  readonly provider: string;
  readonly maskedKey: string;
  readonly status: AssistantKeyStatus;
  readonly priority: AssistantKeyPriority;
  readonly lastFailureReason: AssistantKeyFailureReason | null;
  readonly lastFailureAt: string | null;
  readonly consentVersion: string | null;
  readonly createdAt: string | null;
  readonly rotatedAt: string | null;
  readonly lastUsedAt: string | null;
}

/** `GET /llm/me/assistant-key`. */
export interface AssistantKeyOverview {
  readonly admittedProviders: readonly AssistantKeyProvider[];
  readonly consentVersion: string;
  readonly keys: readonly AssistantKeyItem[];
}

/** `POST .../connection-test` answer when the provider accepts the key. */
export interface AssistantKeyConnectionTest {
  readonly ok: boolean;
  readonly latencyMs: number | null;
}

/**
 * Reasons this screen words itself (`profile.assistantKey.feedback.errors.*`). The other
 * `STUDENT_KEY_REASONS` of core use the shared `errors.byReason.*` message.
 */
export const ASSISTANT_KEY_ERROR_REASONS = [
  'STUDENT_KEY_CONSENT_REQUIRED',
  'STUDENT_KEY_INVALID',
  'STUDENT_KEY_QUOTA',
  'STUDENT_KEY_FAILED',
] as const;

export const ASSISTANT_KEY_ERROR_CODES = [
  'LLM_STUDENT_KEY',
  'LLM_STUDENT_KEY_RATE_LIMITED',
  'VALIDATION_ERROR',
] as const;

export type AssistantKeyErrorCode = (typeof ASSISTANT_KEY_ERROR_CODES)[number];

/** `errors[].code` of a 422 VALIDATION_ERROR on the key field. */
export const ASSISTANT_KEY_FIELD_CODES = ['STUDENT_KEY_FORMAT', 'STUDENT_KEY_LENGTH'] as const;

export type AssistantKeyErrorReason = (typeof ASSISTANT_KEY_ERROR_REASONS)[number];

export type AssistantKeySource = 'STUDENT_PRIMARY' | 'STUDENT_BACKUP' | 'SYSTEM' | 'NONE';

export type SkippedKeyReason =
  'provider_not_admitted' | 'no_model_for_function' | 'suspended' | 'failing' | 'quota_cooldown';

export interface SkippedKey {
  readonly provider: string;
  readonly reason: SkippedKeyReason;
}

export type AssistanceLevel = 'SOCRATIC_TUTOR' | 'ASSISTED' | 'AGENT';

/** Why a function does not answer at a level. */
export type EffectiveReason =
  'FUNCTION_DISABLED' | 'FUNCTION_TEACHER_KEY_ONLY' | 'MODERATOR_UNAVAILABLE' | 'NO_MODEL_ASSIGNED';

/** `GET /llm/me/assistant-key/courses?course_ids=…`. */
export interface AssistantKeyCourseView {
  readonly offeredProviders: readonly string[];
  readonly courses: readonly AssistantKeyCourse[];
}

export interface AssistantKeyCourse {
  readonly courseId: string;
  readonly practiceMode: StudentKeyPracticeMode;
  readonly admittedProviders: readonly string[];
  readonly levels: readonly AssistantKeyCourseLevel[];
}

export interface AssistantKeyCourseLevel {
  readonly assistance: AssistanceLevel;
  readonly source: AssistantKeySource;
  readonly provider: string | null;
  readonly skippedKeys: readonly SkippedKey[];
  readonly unavailableReason: EffectiveReason | null;
}

/** Provider id of the student's ChatGPT account (Codex): connected by device login, never by API key. */
export const CHATGPT_CODEX_PROVIDER = 'chatgpt-codex';

/** `POST .../chatgpt-codex/device-authorization` answer. */
export interface ChatGptCodexDeviceAuthorization {
  /** Opaque, single use. Never shown, logged or stored outside memory. */
  readonly loginHandle: string;
  readonly userCode: string;
  readonly verificationUri: string;
  readonly intervalSeconds: number;
  readonly expiresAt: string;
}

export type ChatGptCodexPollStatus = 'PENDING' | 'CONNECTED';

/** `POST .../chatgpt-codex/device-authorization/poll` answer; `key` only when `CONNECTED`. */
export interface ChatGptCodexPoll {
  readonly status: ChatGptCodexPollStatus;
  readonly key?: AssistantKeyItem;
}
