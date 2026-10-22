import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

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

/**
 * Presentational table of one page of the administrative audit history
 * (S2, HU03): date, user, event and resource. Every row opens its detail, which holds the
 * before/after comparison and the trace: support reads the trace, an ADMIN scanning changes does
 * not need it in the grid.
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
        <ng-template genericTableCell="actor" let-row>
          <div class="cell-line">
            <span class="cell-title">{{ row.actor }}</span>
            <span class="cell-sub">{{ row.role }}</span>
          </div>
        </ng-template>
        <ng-template genericTableCell="action" let-row>
          <generic-badge [tone]="tone(row.actionCode)" size="sm">{{ row.action }}</generic-badge>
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
            <!-- Every row opens its detail, where the trace lives; a row with a change says so. -->
            <button
              genericButton
              type="button"
              variant="link"
              size="sm"
              class="view-change"
              [attr.aria-label]="
                (row.hasChange
                  ? 'admin.backoffice.audit.table.viewChangeOf'
                  : 'admin.backoffice.audit.table.viewDetailOf'
                ) | t: { name: row.resource }
              "
              (click)="openChange(row.eventId, $event)"
            >
              {{
                (row.hasChange
                  ? 'admin.backoffice.audit.table.viewChange'
                  : 'admin.backoffice.audit.table.viewDetail'
                ) | t
              }}
            </button>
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

  /** Emitted with the `eventId` of the entry whose detail the ADMIN opens. */
  readonly changeRequested = output<string>();

  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const header = (column: string): string => this.i18n.t(`${TABLE_KEYS}.columns.${column}`);
    return [
      // Not sortable: the table holds one server page, so a client sort would only reorder
      // that page. TODO(ui-kit#K2): sort on the server once GenericTable has a server mode.
      { key: 'occurredAt', header: header('occurredAt') },
      { key: 'actor', header: header('user') },
      { key: 'action', header: header('event') },
      { key: 'resource', header: header('resource') },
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

  /** Opens the detail of an entry; the click must not also select the row. */
  openChange(eventId: string, event?: Event): void {
    event?.stopPropagation();
    this.changeRequested.emit(eventId);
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
