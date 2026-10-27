import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import {
  GenericBadge,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { auditFieldLabel, auditValueLabel } from '../../data-access/audit-diff.labels';
import { diffRows, isPlainObject } from '../../data-access/audit-diff.view';
import { MISSING_VALUE } from '../../data-access/audit-entry.view';

/** i18n prefix of the comparison texts. */
const DIFF_KEYS = 'admin.backoffice.audit.diff';

/** Value stored under a field of an object; the whole value when there is no field. */
function storedValue(container: unknown, field: string | null): unknown {
  if (field === null) return container;
  return isPlainObject(container) ? container[field] : undefined;
}

/**
 * Before/after comparison of one audited change (S3-15, HU20 CA1).
 *
 * The columns are named "Antes" and "Después" in text and a changed line carries a "Cambió"
 * badge, so the change never depends on colour alone (WCAG 1.4.1). An object is compared key by
 * key, each field and known code by its readable name; a name the dictionary does not know stays
 * as stored, and the stored name of a renamed field is its tooltip. A creation reads
 * "— (nuevo registro)" before and marks no line as changed, since nothing existed to change.
 */
@Component({
  selector: 'app-audit-diff',
  standalone: true,
  imports: [GenericBadge, GenericTable, GenericTableCell, GenericTooltip, TPipe],
  template: `
    <generic-table
      [columns]="columns()"
      [rows]="rows()"
      [searchable]="false"
      [pageSize]="rows().length"
      [caption]="caption()"
    >
      <ng-template genericTableCell="field" let-row>
        @if (row.technical) {
          <generic-tooltip [text]="row.technical">
            <span class="value field-name" tabindex="0">{{ row.field }}</span>
          </generic-tooltip>
        } @else {
          <span class="value">{{ row.field }}</span>
        }
      </ng-template>
      <ng-template genericTableCell="before" let-row>
        <span class="value">{{ row.before }}</span>
      </ng-template>
      <ng-template genericTableCell="after" let-row>
        <span class="after-cell">
          <span class="value">{{ row.after }}</span>
          @if (row.changed) {
            <!-- Read as "5, Cambió" and not "5Cambió" by a screen reader -->
            <span class="tpi-sr-only">,</span>
            <generic-badge tone="gold" size="sm">
              {{ 'admin.backoffice.audit.diff.changed' | t }}
            </generic-badge>
          }
        </span>
      </ng-template>
    </generic-table>
  `,
  styleUrl: './audit-diff.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuditDiffComponent {
  private readonly i18n = inject(I18nPort);

  /** Value before the change; null for a creation. */
  readonly oldValue = input<unknown>(null);
  /** Value after the change. */
  readonly newValue = input<unknown>(null);
  /** Name of what changed, for the table caption (e.g. "Vidas iniciales"). */
  readonly subject = input('');

  private readonly lines = computed(() => diffRows(this.oldValue(), this.newValue()));

  /** A plain value has no field column: one line, before and after. */
  private readonly hasFields = computed(() => this.lines().some(line => line.field !== null));

  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const before = { key: 'before', header: this.i18n.t(`${DIFF_KEYS}.before`) };
    const after = { key: 'after', header: this.i18n.t(`${DIFF_KEYS}.after`) };
    return this.hasFields()
      ? [{ key: 'field', header: this.i18n.t(`${DIFF_KEYS}.field`) }, before, after]
      : [before, after];
  });

  readonly rows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    const newRecord = this.i18n.t(`${DIFF_KEYS}.newRecord`);
    const removed = this.i18n.t(`${DIFF_KEYS}.removed`);
    const isCreation = this.oldValue() === null || this.oldValue() === undefined;
    const after = this.newValue();
    const previous = this.oldValue();
    return this.lines().map(line => {
      const field = line.field;
      const hasAfterField = field !== null && isPlainObject(after) && Object.hasOwn(after, field);
      const readableField = field === null ? '' : auditFieldLabel(this.i18n, field);
      const beforeText =
        line.before === null
          ? null
          : auditValueLabel(this.i18n, field, storedValue(previous, field), line.before);
      const afterText =
        line.after === null
          ? null
          : auditValueLabel(this.i18n, field, storedValue(after, field), line.after);
      // Keep the stored representations when readable labels hide a real difference.
      const labelsHideChange = line.changed && beforeText !== null && beforeText === afterText;
      return {
        field: readableField,
        // The stored name, kept as a tooltip for support when the dictionary renamed it.
        technical: field !== null && readableField !== field ? field : null,
        before:
          (labelsHideChange ? line.before : beforeText) ?? (isCreation ? newRecord : MISSING_VALUE),
        // An explicitly stored null is empty, not removed; a new record cannot remove a field.
        after:
          (labelsHideChange ? line.after : afterText) ??
          (isCreation || hasAfterField ? MISSING_VALUE : removed),
        changed: line.changed,
      };
    });
  });

  readonly caption = computed(() => {
    this.i18n.lang();
    const subject = this.subject().trim();
    return subject
      ? this.i18n.t(`${DIFF_KEYS}.captionOf`, { name: subject })
      : this.i18n.t(`${DIFF_KEYS}.caption`);
  });
}
