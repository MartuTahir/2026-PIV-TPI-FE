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
  readonly authorId?: string;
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
 * GET /api/notifications/chat/courses/{courseId}/retained?status=ABIERTO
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
  readonly courseId?: string;
  readonly channelId?: string;
}

/**
 * Verdict payload submitted by a professor to resolve a reported message incident.
 * PATCH /api/notifications/chat/incidents/{incidentId}/resolve
 */
export interface ResolveReportPayload {
  readonly resolution?: 'ACCEPTED' | 'REJECTED';
  readonly comment?: string;
  readonly notes?: string;
  readonly resolutionNotes?: string;
}

/**
 * Response payload returned upon successfully resolving a report.
 */
export interface ResolveReportResult {
  readonly incidentId: string;
  readonly reportId: string;
  readonly status: string;
  readonly resolvedAt: string;
  readonly resolvedBy?: string;
  readonly resolutionNotes?: string;
  readonly releasedMessageIds?: readonly string[];
  readonly stillProtectedMessageIds?: readonly string[];
}

/**
 * Message retained under an incident (HU 5/3 - T06, BR-01).
 */
export interface RetainedMessageView {
  readonly id: string;
  readonly channelId: string;
  readonly authorId: string;
  readonly authorRole: string;
  readonly content: string;
  readonly roleInIncident: 'ORIGIN' | 'PREVIOUS_CONTEXT' | 'NEXT_CONTEXT';
  readonly moderationStatus: string;
  readonly retentionClass: string;
  readonly createdAt: string;
}

/**
 * Detailed view of a retained incident with its origin and surrounding context messages.
 * GET /api/notifications/chat/courses/{courseId}/retained/{incidentId}
 */
export interface RetainedIncidentDetailResponse {
  readonly incidentId: string;
  readonly courseId: string;
  readonly channelId: string;
  readonly originMessageId: string;
  readonly reason: 'USER_REPORT' | 'MODERATION_BLOCK';
  readonly severity?: 'LOW' | 'MEDIUM' | 'HIGH';
  readonly reportReason?: ReportReasonCategory;
  readonly status: 'ABIERTO' | 'RESUELTO';
  readonly openedAt: string;
  readonly resolvedAt?: string | null;
  readonly resolvedBy?: string | null;
  readonly resolutionNotes?: string | null;
  readonly originMessage?: RetainedMessageView;
  readonly previousContext?: readonly RetainedMessageView[];
  readonly nextContext?: readonly RetainedMessageView[];
  readonly retainedMessages?: readonly RetainedMessageView[];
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

function asString(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return `${value}`;
  return fallback;
}

/**
 * Normalizes an unknown category string to a valid ReportReasonCategory.
 */
export function normalizeReportReason(value: unknown): ReportReasonCategory {
  const normalized = typeof value === 'string' ? value.toUpperCase() : '';
  switch (normalized) {
    case 'HARASSMENT':
      return 'HARASSMENT';
    case 'INAPPROPRIATE_CONTENT':
      return 'INAPPROPRIATE_CONTENT';
    case 'HATE_SPEECH':
      return 'HATE_SPEECH';
    case 'SPAM':
      return 'SPAM';
    case 'VIOLENCE':
      return 'VIOLENCE';
    default:
      return 'OTHER';
  }
}

/**
 * Parses a reported messages queue from an array or a Spring Data Page response.
 */
export function readReportQueue(value: unknown): ProfessorReportQueueItem[] {
  let list: unknown[] = [];
  if (Array.isArray(value)) {
    list = value;
  } else if (value && typeof value === 'object') {
    const raw = value as Record<string, unknown>;
    for (const key of ['content', 'items', 'reports', 'incidents', 'data']) {
      if (Array.isArray(raw[key])) {
        list = raw[key] as unknown[];
        break;
      }
    }
  }

  return list.map(item => {
    const raw = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const reportId = asString(raw['reportId'] ?? raw['incidentId'] ?? raw['incident_id']);
    const messageId = asString(
      raw['messageId'] ?? raw['originMessageId'] ?? raw['origin_message_id'],
    );
    const reasonCategory = normalizeReportReason(
      raw['reportReason'] ?? raw['report_reason'] ?? raw['reasonCategory'] ?? raw['reason'],
    );
    const reportedAt = asString(raw['reportedAt'] ?? raw['openedAt'] ?? raw['opened_at']);
    const rawStatus = asString(raw['status'], 'ABIERTO');
    const status: ReportStatus = rawStatus === 'RESUELTO' ? 'RESUELTO' : 'PENDING';
    const rawSeverity = raw['severity'];
    const severity =
      rawSeverity === 'LOW' || rawSeverity === 'MEDIUM' || rawSeverity === 'HIGH'
        ? rawSeverity
        : undefined;

    const authorName = asString(raw['authorName'] ?? raw['author_name']);
    const reporterName = asString(raw['reporterName'] ?? raw['reporter_name']);
    const reportedContent = asString(raw['reportedContent'] ?? raw['reported_content']);
    const courseId = asString(raw['courseId'] ?? raw['course_id']);
    const channelId = asString(raw['channelId'] ?? raw['channel_id']);
    const authorId = asString(raw['authorId'] ?? raw['author_id']);
    const reporterId = asString(raw['reporterId'] ?? raw['reporter_id']);

    const llmEvaluation =
      (raw['llmEvaluation'] as ReportLlmEvaluation | undefined) ??
      (severity
        ? {
            decision: (raw['reason'] === 'MODERATION_BLOCK' ? 'BLOCK' : 'PENDING') as
              'ALLOW' | 'BLOCK' | 'PENDING',
            severity,
            category: reasonCategory,
          }
        : undefined);

    const context = Array.isArray(raw['context']) ? (raw['context'] as ReportContextMessage[]) : [];

    return {
      reportId,
      messageId,
      authorId,
      authorName,
      reporterId,
      reporterName,
      reportedContent: reportedContent || `[Mensaje ${messageId.slice(0, 8)}]`,
      reasonCategory,
      reasonComment: typeof raw['reasonComment'] === 'string' ? raw['reasonComment'] : undefined,
      reportedAt,
      status,
      llmEvaluation,
      context,
      courseId: courseId || undefined,
      channelId: channelId || undefined,
    };
  });
}
