/**
 * Kafka topic an ingestion event was consumed from.
 *
 * NOTE: T02/T03 renamed their topics during Sprint 1 backend work
 * (`course.events` -> `courses.lifecycle`, `challenge.events` ->
 * `challenges.results`). This model uses the current names; the Slice 6
 * task description still references the old ones.
 */
export type IngestionSourceTopic = 'courses.lifecycle' | 'challenges.results';

/** Outcome the Backoffice ingestion consumer reached for an event. */
export type IngestionEventStatus = 'processed' | 'duplicate' | 'dead-letter';

/**
 * A single event observed by the Backoffice ingestion consumers
 * (`ChallengeEventConsumer` / `CourseEventConsumer`), as surfaced by the
 * ingestion monitor.
 */
export interface IngestionEvent {
  eventId: string;
  eventType: string;
  sourceTopic: IngestionSourceTopic;
  consumer: string;
  status: IngestionEventStatus;
  receivedAt: string;
  /** Rejection reason recorded on the Dead Letter Topic; `null` unless `status` is `'dead-letter'`. */
  dlqReason: string | null;
}

/** Aggregated counters derived from a list of {@link IngestionEvent}. */
export interface IngestionSummary {
  totalProcessed: number;
  totalDuplicates: number;
  totalDeadLettered: number;
  byTopic: Record<IngestionSourceTopic, number>;
}
