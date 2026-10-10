import { formatDate } from '@angular/common';

import { CsvColumn } from '../../07-admin-dashboard-shell/services/export.service';

import { AuditEntry } from './admin-audit.models';

/** Local-time format of the audit timestamps; largest unit first, so text sort is chronological. */
export const AUDIT_TIMESTAMP_FORMAT = 'yyyy-MM-dd HH:mm:ss';

/** Placeholder for a value the backend did not report. */
export const MISSING_VALUE = '—';

/** One audit record flattened for the CSV export. */
export type AuditExportRow = Record<string, unknown> & {
  occurredAt: string;
  actor: string;
  role: string;
  action: string;
  resource: string;
  source: string;
  /** Full correlation id (W3C traceparent); the table only shows its start. */
  trace: string;
  detail: Record<string, unknown> | null;
};

/** Columns of the audit CSV, with the headers the ADMIN reads. */
export const AUDIT_CSV_COLUMNS: CsvColumn<AuditExportRow>[] = [
  { key: 'occurredAt', header: 'Fecha' },
  { key: 'actor', header: 'Actor' },
  { key: 'role', header: 'Rol' },
  { key: 'action', header: 'Acción' },
  { key: 'resource', header: 'Recurso' },
  { key: 'source', header: 'Origen' },
  { key: 'trace', header: 'Traza' },
  { key: 'detail', header: 'Detalle' },
];

/**
 * Audited resource of an entry. The payload has no fixed shape, so the known
 * keys are tried in order: `resource`, then `targetKey`.
 */
export function resourceOf(entry: AuditEntry): string {
  const payload = entry.payload ?? {};
  for (const key of ['resource', 'targetKey']) {
    const value = payload[key];
    if (typeof value === 'string' && value.trim() !== '') {
      return value;
    }
  }
  return MISSING_VALUE;
}

/**
 * Formats an audit timestamp in local time, or returns the raw value when it
 * cannot be parsed (formatDate throws on it).
 *
 * @param value ISO-8601 timestamp of the entry
 * @param locale locale of the app
 */
export function formatAuditTimestamp(value: string, locale: string): string {
  try {
    return formatDate(value, AUDIT_TIMESTAMP_FORMAT, locale);
  } catch {
    return value;
  }
}

/**
 * Flattens one entry into the CSV row: the same values as the table, with the
 * full correlation id and the whole payload as detail.
 *
 * @param entry audit record
 * @param locale locale of the app, for the timestamp
 */
export function toAuditExportRow(entry: AuditEntry, locale: string): AuditExportRow {
  return {
    occurredAt: formatAuditTimestamp(entry.occurredAt, locale),
    actor: entry.actorId ?? MISSING_VALUE,
    role: entry.role ?? MISSING_VALUE,
    action: entry.eventType,
    resource: resourceOf(entry),
    source: entry.source ?? MISSING_VALUE,
    trace: fullTrace(entry),
    detail: entry.payload ?? null,
  };
}

/** Full correlation id of an entry, or the placeholder when it has none. */
function fullTrace(entry: AuditEntry): string {
  const id = entry.correlationId?.trim() ?? '';
  return id === '' ? MISSING_VALUE : id;
}
