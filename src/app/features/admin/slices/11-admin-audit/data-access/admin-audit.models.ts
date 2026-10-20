/** Page size requested to `GET /backoffice/audit` (the backend accepts 1 to 100): 10 rows, the default of every Backoffice table. */
export const AUDIT_PAGE_SIZE = 10;

/** Page size of the export requests: the largest one the backend accepts. */
export const AUDIT_EXPORT_PAGE_SIZE = 100;

/** Most records one export downloads, so a broad filter cannot flood the browser. */
export const MAX_EXPORT_ROWS = 1000;

/** Kind of entity an entry is about, as the backend names it (`AuditEntityTypes`, BE #215). */
export const AUDIT_ENTITY_TYPES = {
  globalParameter: 'GLOBAL_PARAMETER',
  parameterDefinition: 'PARAMETER_DEFINITION',
  systemSetting: 'SYSTEM_SETTING',
} as const;

/**
 * One record of the administrative audit history, as returned by the
 * Backoffice from its own history (FX-03). Only `eventId`, `eventType` and
 * `occurredAt` are always present.
 *
 * `payload`, `oldValue` and `newValue` are data, not wire fields: their keys arrive exactly as
 * the backend stored them (`param_key`, `initialLives`...) and are never renamed (S3-17).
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
  /** Kind of entity, one of {@link AUDIT_ENTITY_TYPES}; null when the backend predates S3-13. */
  entityType?: string | null;
  /** Readable key of the entity (e.g. `PAR-13`), never a UUID. */
  entityKey?: string | null;
  /** Current name of the entity (not the one it had then), else its key. */
  summaryLabel?: string | null;
  /** Value before the change, as JSON; null when the entity was created. */
  oldValue?: unknown;
  /** Value after the change, as JSON. */
  newValue?: unknown;
}

/** One page of the history: `{ items, total, nextOffset }`. */
export interface AuditPage {
  items: AuditEntry[] | null;
  /** Total records matching the filters; `null` when the backend does not report it. */
  total: number | null;
  /** Offset of the next page; `null` on the last page. */
  nextOffset: number | null;
}

/**
 * One record as it travels (`AuditEntryDto`, snake_case). The audit is read without the case
 * converter, so the data keys inside `payload`, `old_value` and `new_value` stay as they are;
 * {@link toAuditEntry} maps the wire names explicitly instead.
 */
export interface AuditEntryWire {
  event_id: string;
  event_type: string;
  occurred_at: string;
  correlation_id?: string | null;
  actor_id?: string | null;
  role?: string | null;
  source?: string | null;
  payload?: Record<string, unknown> | null;
  entity_type?: string | null;
  entity_key?: string | null;
  summary_label?: string | null;
  old_value?: unknown;
  new_value?: unknown;
}

/** One page as it travels (`AuditPageDto`). */
export interface AuditPageWire {
  items?: AuditEntryWire[] | null;
  total?: number | null;
  next_offset?: number | null;
}

/**
 * Filters typed by the ADMIN. Dates keep the `datetime-local` input format
 * (`yyyy-MM-ddTHH:mm`, local time); an empty string means "no filter".
 */
export interface AuditFilters {
  resource: string;
  actorId: string;
  eventType: string;
  /** UI entity / topic grouping; optional for backward compatibility with dashboard widgets. */
  entity?: string;
  from: string;
  to: string;
}

/** Filters with every field empty: the whole history. */
export const EMPTY_AUDIT_FILTERS: AuditFilters = {
  resource: '',
  actorId: '',
  eventType: '',
  entity: '',
  from: '',
  to: '',
};

/** Everything that defines one request: the applied filters and the page offset. */
export interface AuditQuery {
  filters: AuditFilters;
  offset: number;
}

/** File format of an audit export. */
export type AuditExportFormat = 'json' | 'csv';

/** Records of one export, and whether the {@link MAX_EXPORT_ROWS} cap cut it short. */
export interface AuditExport {
  entries: AuditEntry[];
  truncated: boolean;
}
