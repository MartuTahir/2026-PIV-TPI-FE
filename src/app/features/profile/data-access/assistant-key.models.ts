/** Provider an organization admits for a student's own key. */
export interface AssistantKeyProvider {
  readonly provider: string;
  readonly label: string;
}

/** Why the last use of a stored key failed; `null` while the key works. */
export type AssistantKeyFailureReason =
  'STUDENT_KEY_INVALID' | 'STUDENT_KEY_QUOTA' | 'STUDENT_KEY_FAILED';

export type AssistantKeyStatus = 'ACTIVE' | 'FAILING';

/** A stored key as llm-service returns it: only the mask, never the key. */
export interface AssistantKeyItem {
  readonly provider: string;
  readonly maskedKey: string;
  readonly status: AssistantKeyStatus;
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

/** Reasons the backend sends in a ProblemDetail `reason` for this feature. */
export const ASSISTANT_KEY_ERROR_REASONS = [
  'STUDENT_KEY_CONSENT_REQUIRED',
  'STUDENT_KEY_INVALID',
  'STUDENT_KEY_QUOTA',
  'STUDENT_KEY_FAILED',
] as const;

export type AssistantKeyErrorReason = (typeof ASSISTANT_KEY_ERROR_REASONS)[number];
