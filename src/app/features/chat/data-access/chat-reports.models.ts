/**
 * Domain models and DTO contracts for chat message reporting with AI moderation.
 * Conforms to RF-CHT-12 opacity guidelines and Spring Boot backend contracts.
 */

/** Closed catalog of violation reasons for user message reporting (HU 5/3 - T03, RF-CHT-14). */
export type ReportReasonCategory =
  'HARASSMENT' | 'INAPPROPRIATE_CONTENT' | 'HATE_SPEECH' | 'SPAM' | 'VIOLENCE' | 'OTHER';

/** Lifecycle status of a message report incident. */
export type ReportStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'ABIERTO' | 'RESUELTO';

/**
 * Request payload for creating a message report.
 * POST /api/notifications/chat/messages/{messageId}/report
 */
export interface CreateChatReportPayload {
  readonly reason: ReportReasonCategory;
  readonly comment?: string;
}

/**
 * Summary response returned upon reporting a chat message (HU 5/3 - T03).
 * Strictly adheres to RF-CHT-12 opacity rules by omitting reporter identity and internal LLM classifications.
 */
export interface ChatReportCreatedResponse {
  readonly reportId?: string;
  readonly incidentId?: string;
  readonly id?: string;
  readonly messageId: string;
  readonly status: ReportStatus;
  readonly reason: ReportReasonCategory;
  readonly reportedAt?: string;
  readonly createdAt?: string;
}

/**
 * WebSocket broadcast event pushed to /topic/channels/{channelId} when a message
 * is blocked or removed by moderation (LLM or professor verdict).
 */
export interface ChatMessageModeratedEvent {
  readonly eventType: 'MESSAGE_MODERATED';
  readonly messageId: string;
  readonly channelId: string;
  readonly deliveryStatus: 'BLOCKED';
  readonly moderationStatus: 'BLOCKED';
  readonly displayMessage: string;
  readonly timestamp: string;
}
