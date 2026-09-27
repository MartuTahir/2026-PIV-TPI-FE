import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
  computed,
  inject,
  input,
} from '@angular/core';
import { formatDate } from '@angular/common';

import {
  GenericEmptyState,
  GenericTable,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { AuditEntry } from '../../data-access/admin-audit.models';

/** Local-time format of the audit timestamps; largest unit first, so text sort is chronological. */
export const AUDIT_TIMESTAMP_FORMAT = 'yyyy-MM-dd HH:mm:ss';

/** Placeholder for a value T01 did not report. */
export const MISSING_VALUE = '—';

const COLUMNS: GenericTableColumn[] = [
  { key: 'occurredAt', header: 'Fecha', sortable: true },
  { key: 'actor', header: 'Actor', sortable: true, filterable: true },
  { key: 'role', header: 'Rol', sortable: true },
  { key: 'action', header: 'Acción', sortable: true, filterable: true },
  { key: 'resource', header: 'Recurso', sortable: true, filterable: true },
  { key: 'source', header: 'Origen', sortable: true },
];

/**
 * Presentational table of one page of the administrative audit history
 * (S2, HU03): actor, action, resource and date, as the plan requires.
 */
@Component({
  selector: 'app-admin-audit-table',
  standalone: true,
  imports: [GenericTable, GenericEmptyState],
  template: `
    @if (entries().length === 0) {
      <generic-empty-state
        title="Sin registros de auditoría"
        description="No hay acciones administrativas para los filtros elegidos."
      />
    } @else {
      <generic-table [columns]="columns" [rows]="rows()" [pageSize]="entries().length" />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminAuditTableComponent {
  private readonly locale = inject(LOCALE_ID);

  readonly entries = input.required<AuditEntry[]>();

  readonly columns = COLUMNS;

  readonly rows = computed<GenericTableRow[]>(() =>
    this.entries().map(entry => ({
      occurredAt: this.formatTimestamp(entry.occurredAt),
      actor: entry.actorId ?? MISSING_VALUE,
      role: entry.role ?? MISSING_VALUE,
      action: entry.eventType,
      resource: resourceOf(entry),
      source: entry.source ?? MISSING_VALUE,
    })),
  );

  private formatTimestamp(value: string): string {
    // formatDate throws on an unparseable date: show the raw value instead.
    try {
      return formatDate(value, AUDIT_TIMESTAMP_FORMAT, this.locale);
    } catch {
      return value;
    }
  }
}

/**
 * Audited resource of an entry. T01 has not fixed the payload yet, so the
 * known keys are tried in order: `resource`, then `targetKey`.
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
