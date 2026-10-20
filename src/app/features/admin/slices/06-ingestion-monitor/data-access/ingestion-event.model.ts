/** Maximum number of recent events requested from `GET /backoffice/reports/ingestion/events`. */
export const INGESTION_EVENTS_LIMIT = 50;

/**
 * Health of a source (HU21) as the backend computes it: `STALE` when it is late or never
 * published; otherwise `DEGRADED` when more than 5 % of its events failed; otherwise `HEALTHY`.
 */
export type SourceHealthStatus = 'HEALTHY' | 'DEGRADED' | 'STALE';

/**
 * Ingestion counters and freshness (HU10) of a single source team, as
 * returned by `GET /backoffice/reports/health/freshness` (backed by `IngestionStatsQuery`).
 *
 * `stale` is computed by the backend at read time:
 * `now - lastEventAt > thresholdMinutes` (PAR-23, 15 minutes by default).
 *
 * The health fields (HU21) are optional: an older backend does not send them, and other
 * screens build this type from reports that do not carry them.
 */
export interface SourceIngestionStats {
  sourceTeam: string;
  /** ISO-8601 timestamp of the last ingested event; `null` if the source never published. */
  lastEventAt: string | null;
  eventsProcessed: number;
  duplicatesDiscarded: number;
  deadLettered: number;
  stale: boolean;
  /** Minutes elapsed since `lastEventAt`; `null` if the source never published. */
  minutesSinceLastEvent: number | null;
  thresholdMinutes: number;
  /** Events accepted in the last hour. */
  eventsLastHour?: number;
  /** Failed events over every event received, from 0 to 1; cumulative, not of the last hour. */
  errorRatio?: number;
  healthStatus?: SourceHealthStatus;
}

/**
 * Processing status of an ingested event (HU08, Taiga #11108):
 * - `PROCESSED`: successfully consumed, validated and applied to the read models.
 * - `DUPLICATE`: redundant event discarded by idempotency key.
 * - `DEAD_LETTER`: ingestion failure or schema violation routed to Dead Letter Topic.
 */
export type IngestedEventStatus = 'PROCESSED' | 'DUPLICATE' | 'DEAD_LETTER';

/**
 * A single event persisted in the append-only `reporting.ingested_event`
 * table, as returned by `GET /backoffice/reports/ingestion/events`.
 *
 * Extended with tracing, status and diagnostic fields (Taiga #11108).
 */
export interface IngestedEvent {
  eventId: string;
  sourceTeam: string;
  topic: string;
  eventType: string;
  producer: string;
  /** ISO-8601 timestamp set by the producer. */
  occurredAt: string;
  /** ISO-8601 timestamp set by the Backoffice consumer. */
  receivedAt: string;
  /** Processing outcome of the event. Defaults to PROCESSED when omitted by the backend. */
  status?: IngestedEventStatus;
  /** Diagnostic error details when status is DEAD_LETTER; `null` for successful events. */
  errorMessage?: string | null;
  /** Domain entity reference (e.g. challengeId, studentId, courseId). */
  entityId?: string | null;
  /** Distributed correlation identifier for end-to-end event tracing. */
  correlationId?: string | null;
  /** Truncated JSON payload snippet for operator inspection. */
  payloadSnippet?: string | null;
}

/** Resolves the event status from the event envelope or falls back to heuristics. */
export function resolveEventStatus(event: IngestedEvent): IngestedEventStatus {
  if (event.status) {
    return event.status;
  }
  const topic = event.topic?.toUpperCase() ?? '';
  const type = event.eventType?.toUpperCase() ?? '';
  if (
    topic.includes('DLT') ||
    topic.includes('DEAD_LETTER') ||
    type.includes('ERROR') ||
    type.includes('FAIL')
  ) {
    return 'DEAD_LETTER';
  }
  if (type.includes('DUPLICATE')) {
    return 'DUPLICATE';
  }
  return 'PROCESSED';
}

/** Human-readable label for an event status. */
export function eventStatusLabel(status: IngestedEventStatus): string {
  switch (status) {
    case 'PROCESSED':
      return 'Procesado';
    case 'DUPLICATE':
      return 'Duplicado';
    case 'DEAD_LETTER':
      return 'Con error';
  }
}

/** Semantic badge tone for an event status. */
export function eventStatusTone(status: IngestedEventStatus): 'success' | 'neutral' | 'danger' {
  switch (status) {
    case 'PROCESSED':
      return 'success';
    case 'DUPLICATE':
      return 'neutral';
    case 'DEAD_LETTER':
      return 'danger';
  }
}
