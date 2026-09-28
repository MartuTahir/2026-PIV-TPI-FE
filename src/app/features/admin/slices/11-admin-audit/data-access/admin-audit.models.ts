/** Page size requested to `GET /backoffice/audit` (the backend accepts 1 to 100). */
export const AUDIT_PAGE_SIZE = 20;

/**
 * One record of the administrative audit history, as returned by the
 * Backoffice, which reads it from the identity service (T01).
 * Only `eventId`, `eventType` and `occurredAt` are guaranteed by T01.
 */
export interface AuditEntry {
  eventId: string;
  eventType: string;
  /** ISO-8601 timestamp set by the producer of the audited action. */
  occurredAt: string;
  correlationId?: string | null;
  actorId?: string | null;
  role?: string | null;
  source?: string | null;
  payload?: Record<string, unknown> | null;
}

/** One page of the history: `{ items, total, nextOffset }`. */
export interface AuditPage {
  items: AuditEntry[] | null;
  /** Total records matching the filters; `null` when T01 does not report it. */
  total: number | null;
  /** Offset of the next page; `null` on the last page. */
  nextOffset: number | null;
}

/**
 * Filters typed by the ADMIN. Dates keep the `datetime-local` input format
 * (`yyyy-MM-ddTHH:mm`, local time); an empty string means "no filter".
 */
export interface AuditFilters {
  resource: string;
  actorId: string;
  eventType: string;
  from: string;
  to: string;
}

/** Filters with every field empty: the whole history. */
export const EMPTY_AUDIT_FILTERS: AuditFilters = {
  resource: '',
  actorId: '',
  eventType: '',
  from: '',
  to: '',
};

/** Everything that defines one request: the applied filters and the page offset. */
export interface AuditQuery {
  filters: AuditFilters;
  offset: number;
}
