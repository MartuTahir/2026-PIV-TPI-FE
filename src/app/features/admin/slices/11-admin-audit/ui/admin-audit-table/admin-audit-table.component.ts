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
  GenericBadge,
  GenericEmptyState,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { AuditEntry } from '../../data-access/admin-audit.models';
import { eventLabel, eventTone } from '../audit-event-types';

/** Local-time format of the audit timestamps; largest unit first, so text sort is chronological. */
export const AUDIT_TIMESTAMP_FORMAT = 'yyyy-MM-dd HH:mm:ss';

/** Placeholder for a value T01 did not report. */
export const MISSING_VALUE = '—';

const COLUMNS: GenericTableColumn[] = [
  { key: 'occurredAt', header: 'Cuándo', sortable: true },
  { key: 'action', header: 'Evento', sortable: true },
  { key: 'resource', header: 'Recurso y detalle', sortable: true },
  { key: 'trace', header: 'Traza' },
];

/** Characters of the correlation id shown in the trace column; the full id goes in the tooltip. */
const TRACE_PREVIEW_LENGTH = 8;

/**
 * Presentational table of one page of the administrative audit history
 * (S2, HU03): actor, action, resource and date, as the plan requires.
 */
@Component({
  selector: 'app-admin-audit-table',
  standalone: true,
  imports: [GenericBadge, GenericEmptyState, GenericTable, GenericTableCell],
  template: `
    @if (entries().length === 0) {
      <generic-empty-state
        title="Sin registros de auditoría"
        description="No hay acciones administrativas para los filtros elegidos."
      />
    } @else {
      <generic-table
        [columns]="columns"
        [rows]="rows()"
        [searchable]="false"
        [pageSize]="entries().length"
      >
        <ng-template genericTableCell="action" let-row>
          <generic-badge [tone]="tone(row.action)" size="sm">{{ label(row.action) }}</generic-badge>
          <div class="cell-sub">{{ row.actor }} · {{ row.role }}</div>
        </ng-template>
        <ng-template genericTableCell="resource" let-row>
          <div class="cell-title">{{ row.resource }}</div>
          <div class="cell-sub">{{ row.source }}</div>
        </ng-template>
        <ng-template genericTableCell="trace" let-row>
          <span class="mono-id" [attr.title]="row.correlationId">{{ row.trace }}</span>
        </ng-template>
      </generic-table>
    }
  `,
  styles: `
    .cell-title {
      font-weight: 600;
    }
    .cell-sub {
      margin-top: 0.125rem;
      font-size: 0.8125rem;
      color: var(--tpi-text-secondary);
    }
    .mono-id {
      font-family: ui-monospace, monospace;
      font-size: 0.8125rem;
      color: var(--tpi-text-secondary);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminAuditTableComponent {
  private readonly locale = inject(LOCALE_ID);

  readonly entries = input.required<AuditEntry[]>();

  readonly columns = COLUMNS;
  protected readonly label = (type: unknown): string => eventLabel(String(type));
  protected readonly tone = (type: unknown): ReturnType<typeof eventTone> =>
    eventTone(String(type));

  readonly rows = computed<GenericTableRow[]>(() =>
    this.entries().map(entry => ({
      occurredAt: this.formatTimestamp(entry.occurredAt),
      actor: entry.actorId ?? MISSING_VALUE,
      role: entry.role ?? MISSING_VALUE,
      action: entry.eventType,
      resource: resourceOf(entry),
      source: entry.source ?? MISSING_VALUE,
      correlationId: entry.correlationId ?? '',
      trace: traceOf(entry),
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

/** Short, scannable form of the entry's correlation id. */
export function traceOf(entry: AuditEntry): string {
  // A W3C traceparent (`00-<trace-id>-…`) is shown by its trace id, without the version prefix.
  const id = entry.correlationId?.trim().replace(/^00-/, '');
  return id ? `${id.slice(0, TRACE_PREVIEW_LENGTH)}…` : MISSING_VALUE;
}
