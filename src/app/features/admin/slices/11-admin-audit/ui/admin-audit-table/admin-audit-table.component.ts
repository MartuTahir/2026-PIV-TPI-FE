import {
  ChangeDetectionStrategy,
  Component,
  LOCALE_ID,
  computed,
  inject,
  input,
  signal,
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
 * (S2, HU03): actor, action, resource, date, and copyable trace.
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
          <div class="cell-line">
            <generic-badge [tone]="tone(row.action)" size="sm">
              {{ label(row.action) }}
            </generic-badge>
            <span class="cell-sub">{{ row.actor }} · {{ row.role }}</span>
          </div>
        </ng-template>
        <ng-template genericTableCell="resource" let-row>
          <div class="cell-line">
            <span class="cell-title">{{ row.resource }}</span>
            <span class="cell-sub">{{ row.source }}</span>
          </div>
        </ng-template>
        <ng-template genericTableCell="trace" let-row>
          <div class="trace-cell">
            <span class="mono-id" [attr.title]="row.correlationId">{{ row.trace }}</span>
            @if (row.correlationId) {
              <button
                type="button"
                class="copy-btn"
                [attr.aria-label]="'Copiar traza ' + row.correlationId"
                [attr.title]="copiedTrace() === row.correlationId ? 'Copiado' : 'Copiar traza'"
                (click)="copyTrace(row.correlationId, $event)"
              >
                @if (copiedTrace() === row.correlationId) {
                  <svg
                    viewBox="0 0 24 24"
                    width="13"
                    height="13"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.5"
                    aria-hidden="true"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                } @else {
                  <svg
                    viewBox="0 0 24 24"
                    width="13"
                    height="13"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    aria-hidden="true"
                  >
                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                  </svg>
                }
              </button>
            }
          </div>
        </ng-template>
      </generic-table>
    }
  `,
  styles: `
    /* One-line rows (the detail sits beside its main value, not under it): a page of 8 plus
       the pagination fits a 1080p screen at 100% zoom without scrolling. 'table' in the selector
       matches the kit's 'table.tpi-data td' specificity so this padding wins. */
    :host ::ng-deep table td {
      padding-block: 0.375rem;
    }
    /* Every row has the same height and the table always holds a full page (header + 8 rows),
       so the pagination below stays put on a short last page. Keep in step with the page's
       loading skeleton and AUDIT_PAGE_SIZE. */
    :host {
      --audit-row-height: 2.75rem;
    }
    :host ::ng-deep .tpi-table-wrap {
      min-height: calc(9 * var(--audit-row-height) + 2px);
    }
    :host ::ng-deep table tr {
      height: var(--audit-row-height);
    }
    .cell-line {
      display: flex;
      align-items: baseline;
      gap: 0.5rem;
      min-width: 0;
      white-space: nowrap;
    }
    .cell-title {
      font-weight: 600;
    }
    .cell-sub {
      overflow: hidden;
      text-overflow: ellipsis;
      font-size: 0.8125rem;
      color: var(--tpi-text-secondary);
    }
    .mono-id {
      font-family: ui-monospace, monospace;
      font-size: 0.8125rem;
      color: var(--tpi-text-secondary);
    }
    .trace-cell {
      display: inline-flex;
      align-items: center;
      gap: 0.375rem;
    }
    .copy-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 0.25rem;
      border: none;
      background: transparent;
      color: var(--tpi-text-secondary, #94a3b8);
      border-radius: 0.25rem;
      cursor: pointer;
      transition:
        color 0.15s,
        background-color 0.15s;
    }
    .copy-btn:hover {
      color: var(--tpi-text, #f8fafc);
      background: color-mix(in srgb, var(--tpi-text) 10%, transparent);
    }
    .copy-btn:focus-visible {
      outline: 2px solid var(--tpi-primary, #38bdf8);
      outline-offset: 1px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminAuditTableComponent {
  private readonly locale = inject(LOCALE_ID);

  readonly entries = input.required<AuditEntry[]>();
  readonly copiedTrace = signal<string | null>(null);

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

  copyTrace(trace: string, event?: Event): void {
    event?.stopPropagation();
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(trace);
      this.copiedTrace.set(trace);
      setTimeout(() => {
        if (this.copiedTrace() === trace) {
          this.copiedTrace.set(null);
        }
      }, 2000);
    }
  }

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
