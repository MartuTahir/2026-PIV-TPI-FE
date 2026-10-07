import { formatDate } from '@angular/common';

import { AuditEntry } from './admin-audit.models';
import {
  AUDIT_CSV_COLUMNS,
  AUDIT_TIMESTAMP_FORMAT,
  MISSING_VALUE,
  formatAuditTimestamp,
  toAuditExportRow,
} from './audit-entry.view';

const entry: AuditEntry = {
  eventId: 'evt-1',
  eventType: 'PARAMETER_CHANGED',
  occurredAt: '2026-10-06T15:30:00Z',
  actorId: 'usr-admin-1',
  role: 'ADMIN',
  source: 'backoffice-service',
  correlationId: '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01',
  payload: { resource: 'PAR-13', version: 3, reason: 'Meeting adjustment' },
};

describe('toAuditExportRow', () => {
  it('toAuditExportRow_fullEntry_mapsTheTableColumnsAndThePayload', () => {
    // GIVEN / WHEN
    const row = toAuditExportRow(entry, 'en-US');

    // THEN
    expect(row).toEqual({
      occurredAt: formatDate(entry.occurredAt, AUDIT_TIMESTAMP_FORMAT, 'en-US'),
      actor: 'usr-admin-1',
      role: 'ADMIN',
      action: 'PARAMETER_CHANGED',
      resource: 'PAR-13',
      source: 'backoffice-service',
      trace: '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01',
      detail: { resource: 'PAR-13', version: 3, reason: 'Meeting adjustment' },
    });
  });

  it('toAuditExportRow_minimalEntry_usesPlaceholdersAndNullDetail', () => {
    // GIVEN
    const minimal: AuditEntry = {
      eventId: 'evt-2',
      eventType: 'PARAMETER_CHANGED',
      occurredAt: '2026-10-06T15:30:00Z',
    };

    // WHEN
    const row = toAuditExportRow(minimal, 'en-US');

    // THEN
    expect(row.actor).toBe(MISSING_VALUE);
    expect(row.role).toBe(MISSING_VALUE);
    expect(row.resource).toBe(MISSING_VALUE);
    expect(row.source).toBe(MISSING_VALUE);
    expect(row.trace).toBe(MISSING_VALUE);
    expect(row.detail).toBeNull();
  });
});

describe('formatAuditTimestamp', () => {
  it('formatAuditTimestamp_unparseableValue_returnsItAsIs', () => {
    // GIVEN / WHEN
    const formatted = formatAuditTimestamp('not-a-date', 'en-US');

    // THEN
    expect(formatted).toBe('not-a-date');
  });
});

describe('AUDIT_CSV_COLUMNS', () => {
  it('AUDIT_CSV_COLUMNS_order_matchesTheTableAndEndsWithTheDetail', () => {
    // GIVEN / WHEN
    const headers = AUDIT_CSV_COLUMNS.map(column => column.header);

    // THEN
    expect(headers).toEqual([
      'Fecha',
      'Actor',
      'Rol',
      'Acción',
      'Recurso',
      'Origen',
      'Traza',
      'Detalle',
    ]);
  });
});
