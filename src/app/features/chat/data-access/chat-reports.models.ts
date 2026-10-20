/**
 * Domain models and DTO contracts for chat message reporting with AI moderation.
 * Conforms to RF-CHT-12 opacity guidelines and Spring Boot backend contracts.
 */

/** Closed catalog of violation reasons for user message reporting (HU 5/3 - T03, RF-CHT-14). */
export type ReportReasonCategory =
  'HARASSMENT' | 'INAPPROPRIATE_CONTENT' | 'HATE_SPEECH' | 'SPAM' | 'VIOLENCE' | 'OTHER';

/** Lifecycle status of a message report incident. */
export type ReportStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED';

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
  readonly incidentId: string;
  readonly messageId: string;
  readonly status: ReportStatus;
  readonly reason: ReportReasonCategory;
  readonly reportedAt: string;
}

/**
 * Adjacent chat message context used by professors to evaluate reported incidents.
 */
export interface ReportContextMessage {
  readonly position: number;
  readonly senderName: string;
  readonly text: string;
}

/**
 * LLM moderation assessment details exposed exclusively to professors and administrators.
 */
export interface ReportLlmEvaluation {
  readonly decision: 'ALLOW' | 'BLOCK' | 'PENDING';
  readonly severity: 'LOW' | 'MEDIUM' | 'HIGH';
  readonly category: string;
  readonly classifierUsed?: string;
}

/**
 * Item in the professor's moderation queue for reported room messages.
 * GET /api/notifications/chat/professor/courses/{courseId}/reports?status=PENDING
 */
export interface ProfessorReportQueueItem {
  readonly reportId: string;
  readonly messageId: string;
  readonly reporterId: string;
  readonly reporterName: string;
  readonly authorId: string;
  readonly authorName: string;
  readonly reportedContent: string;
  readonly reasonCategory: ReportReasonCategory;
  readonly reasonComment?: string;
  readonly reportedAt: string;
  readonly status: ReportStatus;
  readonly llmEvaluation?: ReportLlmEvaluation;
  readonly context: readonly ReportContextMessage[];
}

/**
 * Verdict payload submitted by a professor to resolve a reported message incident.
 * PATCH /api/notifications/chat/incidents/{incidentId}/resolve
 */
export interface ResolveReportPayload {
  readonly resolution: 'ACCEPTED' | 'REJECTED';
  readonly comment?: string;
  readonly notes?: string;
  readonly resolutionNotes?: string;
}

/**
 * Response payload returned upon successfully resolving a report.
 */
export interface ResolveReportResult {
  readonly reportId: string;
  readonly status: 'ACCEPTED' | 'REJECTED';
  readonly resolvedAt: string;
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
