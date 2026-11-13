import { formatDate } from '@angular/common';

import en from '../../../../../../assets/i18n/en.json';
import es from '../../../../../../assets/i18n/es.json';
import pt from '../../../../../../assets/i18n/pt.json';

import { formatInstant } from '../../../../../core/format';
import { CsvColumn } from '../../../../../core/services/export.service';

import { AuditEntry } from './admin-audit.models';
import { auditActorLabelKey } from './audit-event-types';

/** Local-time format of the audit timestamps; largest unit first, so text sort is chronological. */
export const AUDIT_TIMESTAMP_FORMAT = 'yyyy-MM-dd HH:mm:ss';

/** Placeholder for a value the backend did not report. */
export const MISSING_VALUE = '—';

/** Account ids are UUIDs; a person must never be read as one on screen. */
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Name shown for a person whose account could not be named (also the export default). */
export const UNNAMED_PERSON = 'Usuario sin nombre';

/** Whether a value is an account id, which the ADMIN must not be shown as it is. */
export function isUuid(value: string | null | undefined): boolean {
  return UUID_PATTERN.test(value?.trim() ?? '');
}

/** How a person is named: the names already read, and the texts for when there is none. */
export interface PersonNaming {
  /** Fallback for an account that could not be named. */
  unnamed: string;
  /** True while names are still being read, so the cell waits instead of saying "unnamed". */
  resolving: boolean;
}

/**
 * Text for an id that names a person: the name when it is known; for an account id never the id
 * itself ("…" while its name is being read, the unnamed text otherwise); any other code as it came.
 *
 * @param id actor or resource id of the entry
 * @param names names read so far, by account id
 * @param naming texts for the cases without a name
 */
export function personLabel(
  id: string | null | undefined,
  names: ReadonlyMap<string, string>,
  naming: PersonNaming,
): string {
  const value = id?.trim() ?? '';
  if (value === '') {
    return MISSING_VALUE;
  }
  if (!isUuid(value)) {
    return value;
  }
  // A name made only of spaces (an account without names) is no name: it falls back like a missing one.
  const name = names.get(value)?.trim();
  if (name) {
    return name;
  }
  return naming.resolving ? '…' : naming.unnamed;
}

/** Account ids an entry names (its actor and, when it is an account id, its resource). */
export function personIdsOf(entries: AuditEntry[]): string[] {
  const ids = new Set<string>();
  for (const entry of entries) {
    for (const id of [entry.actorId, resourceOf(entry)]) {
      if (id && isUuid(id)) {
        ids.add(id.trim());
      }
    }
  }
  return [...ids];
}

/** One audit record flattened for the CSV export. */
export type AuditExportRow = Record<string, unknown> & {
  occurredAt: string;
  actor: string;
  role: string;
  action: string;
  resource: string;
  source: string;
  reason: string;
  entityType: string;
  /** Value before the change, as stored (JSON in the cell); null for a creation. */
  before: unknown;
  /** Value after the change, as stored. */
  after: unknown;
  detail: Record<string, unknown> | null;
};

/**
 * Columns of the audit CSV, with i18n keys for the headers. The resource holds the stable key
 * (`entityKey`, e.g. `PAR-12`): the file is for filtering and joining, and a key does not change
 * when the parameter is renamed. The table on screen shows the stored name (`summaryLabel`)
 * followed by that same key, so a row of the file can be found on screen.
 */
export const AUDIT_CSV_COLUMNS: CsvColumn<AuditExportRow>[] = [
  { key: 'occurredAt', header: 'admin.backoffice.audit.export.columns.occurredAt' },
  { key: 'actor', header: 'admin.backoffice.audit.export.columns.actor' },
  { key: 'role', header: 'admin.backoffice.audit.export.columns.role' },
  { key: 'action', header: 'admin.backoffice.audit.export.columns.action' },
  { key: 'resource', header: 'admin.backoffice.audit.export.columns.resource' },
  { key: 'source', header: 'admin.backoffice.audit.export.columns.source' },
  { key: 'entityType', header: 'admin.backoffice.audit.export.columns.entityType' },
  { key: 'reason', header: 'admin.backoffice.audit.export.columns.reason' },
  { key: 'before', header: 'admin.backoffice.audit.export.columns.before' },
  { key: 'after', header: 'admin.backoffice.audit.export.columns.after' },
  { key: 'detail', header: 'admin.backoffice.audit.export.columns.detail' },
];

/** A cell a spreadsheet would run as a formula (`=`, `+`, `-`, `@`, tab or carriage return). */
const FORMULA_START = /^[=+\-@\t\r]/;

/** A plain number, which a spreadsheet reads as a number even with a leading sign. */
const PLAIN_NUMBER = /^[+-]?\d+([.,]\d+)?$/;

/**
 * Audited resource of an entry: its `entityKey` (BE #215), never a UUID. An entry without one
 * comes from an older backend, whose payload has no fixed shape, so the known keys are tried in
 * order. The payload arrives with its keys as stored (S3-17): `resource`, `param_key` (a
 * parameter change), then `target_key`; the camelCase forms are still read for older rows.
 */
export function resourceOf(entry: AuditEntry): string {
  const entityKey = entry.entityKey?.trim();
  if (entityKey) {
    return entityKey;
  }
  const payload = entry.payload ?? {};
  for (const key of ['resource', 'param_key', 'paramKey', 'target_key', 'targetKey']) {
    const value = payload[key];
    if (typeof value === 'string' && value.trim() !== '') {
      return value;
    }
  }
  return MISSING_VALUE;
}

/**
 * Key of the entity (`PAR-13`) when the entry is titled by its name, so the ADMIN can match it
 * against the "Recurso" filter and the CSV, which use the key; empty when the title is the key.
 */
export function resourceKeyOf(entry: AuditEntry): string {
  const name = entry.summaryLabel?.trim() ?? '';
  const key = entry.entityKey?.trim() ?? '';
  return name !== '' && key !== '' && key !== name ? key : '';
}

/**
 * Formats an audit timestamp with {@link AUDIT_TIMESTAMP_FORMAT}, or returns the raw value when it
 * cannot be parsed. With a time zone (SYS-02) it shows the same hour as the table; without one, the
 * browser's.
 *
 * @param value ISO-8601 timestamp of the entry
 * @param locale locale of the app
 * @param timeZone IANA zone of SYS-02, e.g. `America/Argentina/Cordoba`
 */
export function formatAuditTimestamp(value: string, locale: string, timeZone?: string): string {
  if (timeZone) {
    return formatInstant(value, AUDIT_TIMESTAMP_FORMAT, locale, timeZone);
  }
  try {
    return formatDate(value, AUDIT_TIMESTAMP_FORMAT, locale);
  } catch {
    return value;
  }
}

/**
 * A text cell a spreadsheet would read as a formula, made literal with a leading `'` (OWASP CSV
 * injection). Texts typed by an ADMIN (a reason, a text parameter) reach the file as they are.
 * Numbers and anything else pass untouched.
 *
 * @param value cell value
 */
export function csvSafe(value: unknown): unknown {
  if (typeof value !== 'string' || !FORMULA_START.test(value) || PLAIN_NUMBER.test(value)) {
    return value;
  }
  return `'${value}`;
}

/**
 * Flattens one entry into the CSV row: the same values as the table, with the
 * full correlation id and the whole payload as detail. Text cells go through {@link csvSafe}.
 *
 * @param entry audit record
 * @param locale locale of the app, for the timestamp
 * @param naming names read so far and the unnamed text; without it an account id reads as unnamed
 * @param timeZone zone of SYS-02, so the file shows the hour the table shows
 */
export function toAuditExportRow(
  entry: AuditEntry,
  locale: string,
  naming: { names: ReadonlyMap<string, string>; unnamed: string; noAuthor?: string } = {
    names: new Map(),
    unnamed: UNNAMED_PERSON,
  },
  timeZone?: string,
): AuditExportRow {
  const person = { unnamed: naming.unnamed, resolving: false };
  const actorName = entry.actorName?.trim();
  let actor = personLabel(entry.actorId, naming.names, person);
  if (actorName !== undefined && actorName.length > 0) {
    actor = actorName;
  }
  if (
    auditActorLabelKey(entry.actorId, entry.actorKind) === 'admin.backoffice.audit.actor.noAuthor'
  ) {
    // This pure export mapper has no injected port: read the same dictionary key by export locale.
    const labels = locale.startsWith('pt') ? pt : locale.startsWith('en') ? en : es;
    actor = naming.noAuthor ?? labels.admin.backoffice.audit.actor.noAuthor;
  }
  return {
    occurredAt: formatAuditTimestamp(entry.occurredAt, locale, timeZone),
    actor: csvSafe(actor) as string,
    role: csvSafe(entry.role ?? MISSING_VALUE) as string,
    action: csvSafe(entry.eventType) as string,
    resource: csvSafe(personLabel(resourceOf(entry), naming.names, person)) as string,
    source: csvSafe(entry.source ?? MISSING_VALUE) as string,
    reason: csvSafe(entry.reason ?? MISSING_VALUE) as string,
    entityType: csvSafe(entry.entityType ?? MISSING_VALUE) as string,
    before: csvSafe(entry.oldValue ?? null),
    after: csvSafe(entry.newValue ?? null),
    detail: entry.payload ?? null,
  };
}
