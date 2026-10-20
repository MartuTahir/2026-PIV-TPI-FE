import { AuditEntry, AuditEntryWire, AuditPage, AuditPageWire } from './admin-audit.models';

/**
 * Reads one page of `GET /backoffice/audit` as it travels (S3-17).
 *
 * The audit requests skip the case converter (`skipCaseConversion()`): it would also rename the
 * keys inside `payload`, `old_value` and `new_value`, which are data the ADMIN must read as they
 * were stored. Only the wire names are mapped here, one by one. A body that is not an object, or a
 * backend that predates S3-13 and does not send the entity fields, reads as empty or null.
 *
 * @param body response body
 */
export function toAuditPage(body: unknown): AuditPage {
  const page = isObject(body) ? (body as AuditPageWire) : {};
  return {
    items: Array.isArray(page.items)
      ? page.items.filter((item): item is AuditEntryWire => isObject(item)).map(toAuditEntry)
      : null,
    total: typeof page.total === 'number' ? page.total : null,
    nextOffset: typeof page.next_offset === 'number' ? page.next_offset : null,
  };
}

/**
 * Maps one wire entry to the front model, keeping the data keys untouched.
 *
 * @param wire entry as it travels
 */
export function toAuditEntry(wire: AuditEntryWire): AuditEntry {
  return {
    eventId: wire.event_id,
    eventType: wire.event_type,
    occurredAt: wire.occurred_at,
    correlationId: wire.correlation_id ?? null,
    actorId: wire.actor_id ?? null,
    role: wire.role ?? null,
    source: wire.source ?? null,
    payload: isObject(wire.payload) ? wire.payload : null,
    entityType: wire.entity_type ?? null,
    entityKey: wire.entity_key ?? null,
    summaryLabel: wire.summary_label ?? null,
    oldValue: wire.old_value ?? null,
    newValue: wire.new_value ?? null,
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
