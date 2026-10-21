/**
 * Domain models for chat moderation appeals review by professors (HU 4/7).
 */

export type AppealStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED';

export type ModerationSeverity = 'LOW' | 'MEDIUM' | 'HIGH';

/**
 * Item in the professor's appeal review queue with adjacent context (RF-CHT-14).
 */
export interface AppealQueueItem {
  readonly appealId: string;
  readonly messageId: string;
  readonly studentId: string;
  readonly studentName: string;
  readonly studentLegajo: string;
  readonly blockedContent: string;
  readonly detectedCategory: string;
  readonly severity: ModerationSeverity;
  readonly appealReason: string;
  readonly previousMessage: string | null;
  readonly nextMessage: string | null;
  readonly status: AppealStatus;
  readonly createdAt: string;
  readonly resolutionComment?: string | null;
  readonly resolvedAt?: string | null;
}

/**
 * Request payload for resolving an appeal with a professor verdict.
 */
export interface AppealResolutionPayload {
  readonly resolutionStatus: 'ACCEPTED' | 'REJECTED';
  readonly resolutionComment: string;
}

/**
 * Response payload returned upon successfully resolving an appeal.
 */
export interface AppealResolutionResult {
  readonly appealId: string;
  readonly status: 'ACCEPTED' | 'REJECTED';
  readonly messageDeliveryStatus?: string;
  readonly resolvedAt: string;
  readonly resolutionComment?: string;
}

/**
 * The queue is an array, or a page whose items live under `content`, `items`,
 * `appeals` or `data`. Anything else is an empty queue, not a parse failure.
 */
export function readAppealQueue(value: unknown): AppealQueueItem[] {
  if (Array.isArray(value)) return value as AppealQueueItem[];
  if (!value || typeof value !== 'object') return [];
  const raw = value as Record<string, unknown>;
  for (const key of ['content', 'items', 'appeals', 'data']) {
    if (Array.isArray(raw[key])) return raw[key] as AppealQueueItem[];
  }
  return [];
}
