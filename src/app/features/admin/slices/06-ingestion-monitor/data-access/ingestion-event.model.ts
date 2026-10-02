/** Maximum number of recent events requested from `GET /backoffice/reports/ingestion/events`. */
export const INGESTION_EVENTS_LIMIT = 50;

/**
 * Ingestion counters and freshness (HU10) of a single source team, as
 * returned by `GET /backoffice/reports/health/freshness` (backed by `IngestionStatsQuery`).
 *
 * `stale` is computed by the backend at read time:
 * `now - lastEventAt > thresholdMinutes` (PAR-23, 15 minutes by default).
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
}

/**
 * A single event persisted in the append-only `reporting.ingested_event`
 * table, as returned by `GET /backoffice/reports/ingestion/events`.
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
}
