import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButtonStyle,
  GenericEmptyState,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../../../core/format';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { RoleLabelPipe } from '../../../../../../core/utils/role-label.pipe';
import { AuditEntry } from '../../data-access/admin-audit.models';
import {
  changeSummary,
  changedFieldCount,
  createdFieldCount,
  hasChange,
  isCreation,
  isRemoval,
  removedFieldCount,
} from '../../data-access/audit-diff.view';
import { personLabel, resourceKeyOf, resourceOf } from '../../data-access/audit-entry.view';
import {
  auditActorLabelKey,
  auditSourceLabelKey,
  eventLabelKey,
  eventTone,
  serviceRoleLabelKey,
} from '../../data-access/audit-event-types';

/** Local-time format of the audit timestamps; largest unit first, so text sort is chronological. */
export const AUDIT_TIMESTAMP_FORMAT = 'yyyy-MM-dd HH:mm:ss';

/** Placeholder for a value T01 did not report. */
export const MISSING_VALUE = '—';

/** i18n prefix of the table texts. */
const TABLE_KEYS = 'admin.backoffice.audit.table';

/** Characters of the correlation id shown in the trace column; the full id goes in the tooltip. */
const TRACE_PREVIEW_LENGTH = 8;

/**
 * Presentational table of one page of the administrative audit history
 * (S2, HU03): actor, action, resource, date, and copyable trace.
 *
 * Backend codes are shown by their name in the active language; a code that has no name yet is
 * shown as it came, so two different values never look alike on a screen meant to trace them.
 * The rows hold the visible text of every cell.
 */
@Component({
  selector: 'app-admin-audit-table',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButtonStyle,
    GenericEmptyState,
    GenericTable,
    GenericTableCell,
    TPipe,
  ],
  // RoleLabelPipe names the person roles exactly as the rest of the app does.
  providers: [RoleLabelPipe],
  template: `
    @if (entries().length === 0) {
      <generic-empty-state
        [title]="'admin.backoffice.audit.table.emptyTitle' | t"
        [description]="'admin.backoffice.audit.table.emptyDescription' | t"
      />
    } @else {
      <generic-table
        [columns]="columns()"
        [rows]="rows()"
        [searchable]="false"
        [pageSize]="entries().length"
        [caption]="'admin.backoffice.audit.table.caption' | t"
      >
        <ng-template genericTableCell="action" let-row>
          <div class="cell-line">
            <generic-badge [tone]="tone(row.actionCode)" size="sm">{{ row.action }}</generic-badge>
            <span class="cell-sub">{{ row.actor }} · {{ row.role }}</span>
          </div>
        </ng-template>
        <ng-template genericTableCell="resource" let-row>
          <div class="cell-line">
            <span class="cell-title">{{ row.resource }}</span>
            @if (row.resourceKey) {
              <span class="cell-sub">{{ row.resourceKey }}</span>
            }
            @if (row.change) {
              <span class="cell-sub change">{{ row.change }}</span>
            } @else {
              <span class="cell-sub">{{ row.source }}</span>
            }
            @if (row.hasChange) {
              <button
                genericButton
                type="button"
                variant="link"
                size="sm"
                class="view-change"
                [attr.aria-label]="
                  'admin.backoffice.audit.table.viewChangeOf' | t: { name: row.resource }
                "
                (click)="openChange(row.eventId, $event)"
              >
                {{ 'admin.backoffice.audit.table.viewChange' | t }}
              </button>
            }
          </div>
        </ng-template>
        <ng-template genericTableCell="trace" let-row>
          <div class="trace-cell">
            <span class="mono-id" [attr.title]="row.correlationId">{{ row.trace }}</span>
            @if (row.correlationId) {
              <button
                type="button"
                class="copy-btn"
                [attr.aria-label]="
                  'admin.backoffice.audit.table.copyTraceOf' | t: { id: row.correlationId }
                "
                [attr.title]="
                  (copiedTrace() === row.correlationId
                    ? 'admin.backoffice.audit.table.copied'
                    : 'admin.backoffice.audit.table.copyTrace'
                  ) | t
                "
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
    /* One-line rows (the detail sits beside its main value, not under it): a page of 10 plus
       the pagination fits a 1080p screen at 100% zoom without scrolling. 'table' in the selector
       matches the kit's 'table.tpi-data td' specificity so this padding wins. */
    :host ::ng-deep table td {
      padding-block: 0.375rem;
    }
    /* Every row has the same height and the table always holds a full page (header + 10 rows),
       so the pagination below stays put on a short last page. Keep in step with the page's
       loading skeleton and AUDIT_PAGE_SIZE. */
    :host {
      --audit-row-height: 2.75rem;
    }
    :host ::ng-deep .tpi-table-wrap {
      min-height: calc(11 * var(--audit-row-height) + 2px);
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
    .view-change {
      flex-shrink: 0;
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
    /* At least 24x24 px, the WCAG 2.2 target size. */
    .copy-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 1.5rem;
      min-height: 1.5rem;
      padding: 0.25rem;
      border: none;
      background: transparent;
      color: var(--tpi-text-secondary);
      border-radius: 0.25rem;
      cursor: pointer;
      transition:
        color 0.15s,
        background-color 0.15s;
    }
    .copy-btn:hover {
      color: var(--tpi-text);
      background: color-mix(in srgb, var(--tpi-text) 10%, transparent);
    }
    .copy-btn:focus-visible {
      outline: 2px solid var(--tpi-primary);
      outline-offset: 1px;
    }
    @media (prefers-reduced-motion: reduce) {
      .copy-btn {
        transition: none;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminAuditTableComponent {
  private readonly format = inject(RegionalFormatService);
  private readonly i18n = inject(I18nPort);
  private readonly roleLabel = inject(RoleLabelPipe);

  readonly entries = input.required<AuditEntry[]>();
  /** Names of the accounts the entries mention, by account id; an id is never shown as it is. */
  readonly names = input<ReadonlyMap<string, string>>(new Map());
  /** True while those names are still being read, so a cell waits instead of saying "unnamed". */
  readonly resolving = input(false);
  readonly copiedTrace = signal<string | null>(null);

  /** Emitted with the `eventId` of the entry whose before/after comparison the ADMIN opens. */
  readonly changeRequested = output<string>();

  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const header = (column: string): string => this.i18n.t(`${TABLE_KEYS}.columns.${column}`);
    return [
      // Not sortable: the table holds one server page, so a client sort would only reorder
      // that page. TODO(ui-kit#K2): sort on the server once GenericTable has a server mode.
      { key: 'occurredAt', header: header('occurredAt') },
      { key: 'action', header: header('event') },
      { key: 'resource', header: header('resource') },
      { key: 'trace', header: header('trace') },
    ];
  });

  protected readonly tone = (code: unknown): ReturnType<typeof eventTone> =>
    eventTone(String(code));

  /**
   * One row per entry with the visible text of every cell; `actionCode` keeps the badge tone.
   * The resource is the current name of the entity when the backend sends it (`summaryLabel`),
   * followed by its key (`resourceKey`), and `change` is the short form of its before/after
   * (`3 → 5`).
   */
  readonly rows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    const naming = {
      unnamed: this.i18n.t(`${TABLE_KEYS}.unnamedPerson`),
      resolving: this.resolving(),
    };
    const names = this.names();
    return this.entries().map(entry => ({
      eventId: entry.eventId,
      occurredAt: this.format.dateTime(entry.occurredAt) || MISSING_VALUE,
      actor: auditActorLabelKey(entry.actorId)
        ? this.named(auditActorLabelKey(entry.actorId), entry.actorId)
        : personLabel(entry.actorId, names, naming),
      role: this.roleName(entry.role),
      action: this.named(eventLabelKey(entry.eventType), entry.eventType),
      actionCode: entry.eventType,
      resource: this.resourceName(entry, names, naming),
      resourceKey: resourceKeyOf(entry),
      source: this.named(auditSourceLabelKey(entry.source), entry.source),
      change: this.changeText(entry),
      hasChange: hasChange(entry),
      correlationId: entry.correlationId ?? '',
      trace: traceOf(entry),
    }));
  });

  /** Current name of the entity when the backend sends one, else the resource as a person or code. */
  private resourceName(
    entry: AuditEntry,
    names: ReadonlyMap<string, string>,
    naming: { unnamed: string; resolving: boolean },
  ): string {
    const name = entry.summaryLabel?.trim() ?? '';
    return name !== '' ? name : personLabel(resourceOf(entry), names, naming);
  }

  /** Opens the comparison of an entry; the click must not also select the row. */
  openChange(eventId: string, event?: Event): void {
    event?.stopPropagation();
    this.changeRequested.emit(eventId);
  }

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

  /** The name behind an i18n key; without one, the code as it came, or "—" when it is missing. */
  private named(key: string | null, raw: string | null | undefined): string {
    if (key) {
      return this.i18n.t(key);
    }
    return raw?.trim() ? raw : MISSING_VALUE;
  }

  /** A service call is named here; a person's role (or any other value) by `RoleLabelPipe`. */
  private roleName(role: string | null | undefined): string {
    if (!role?.trim()) {
      return MISSING_VALUE;
    }
    const serviceKey = serviceRoleLabelKey(role);
    return serviceKey ? this.i18n.t(serviceKey) : this.roleLabel.transform(role);
  }

  /**
   * `3 → 5`, `Nuevo: 5`, `Quitado: 3`, `Campos del nuevo registro: 9` (a created object),
   * `Campos quitados: 9` (a removed object) or `Campos que cambiaron: 2`; empty for an entry
   * without a comparison. A removal is named in words, as the drawer does, so the row never ends
   * in `3 →`.
   */
  private changeText(entry: AuditEntry): string {
    if (!hasChange(entry)) {
      return '';
    }
    const summary = changeSummary(entry);
    if (summary === null && isCreation(entry)) {
      // A new object did not change any field: it starts with them.
      return this.i18n.t(`${TABLE_KEYS}.createdFields`, { count: createdFieldCount(entry) });
    }
    if (summary === null && isRemoval(entry)) {
      return this.i18n.t(`${TABLE_KEYS}.removedFields`, { count: removedFieldCount(entry) });
    }
    if (summary === null) {
      return this.i18n.t(`${TABLE_KEYS}.changedFields`, { count: changedFieldCount(entry) });
    }
    if (summary.before === null) {
      return this.i18n.t(`${TABLE_KEYS}.createdValue`, { value: summary.after ?? '' });
    }
    if (summary.after === null) {
      return this.i18n.t(`${TABLE_KEYS}.removedValue`, { value: summary.before });
    }
    return `${summary.before} → ${summary.after}`;
  }
}

/** Short, scannable form of the entry's correlation id. */
export function traceOf(entry: AuditEntry): string {
  // A W3C traceparent (`00-<trace-id>-…`) is shown by its trace id, without the version prefix.
  const id = entry.correlationId?.trim().replace(/^00-/, '');
  return id ? `${id.slice(0, TRACE_PREVIEW_LENGTH)}…` : MISSING_VALUE;
}
