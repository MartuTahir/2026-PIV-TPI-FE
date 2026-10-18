import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericEmptyState,
  GenericMenuItem,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import {
  ALERT_INDICATOR_LABELS,
  ALERT_INDICATOR_UNITS,
  AlertThreshold,
} from '../../data-access/alerts.models';
import { RowActionsMenuComponent } from '../../../../../../core/ui/row-actions-menu/row-actions-menu.component';

/** Said of a course whose name nobody could read, instead of showing a piece of its id. */
const UNNAMED_COURSE = 'Curso sin nombre';

/** Actions of every row, in the three-dots menu; a constant so the menu is not rebuilt each pass. */
const ROW_ACTIONS: GenericMenuItem[] = [
  { id: 'edit', label: 'Editar' },
  { id: 'delete', label: 'Eliminar', danger: true },
];

/**
 * Presentational component rendering the list/table of configurable alert thresholds.
 */
@Component({
  selector: 'app-alert-threshold-table',
  standalone: true,
  imports: [
    GenericBadge,
    GenericEmptyState,
    GenericTable,
    GenericTableCell,
    RowActionsMenuComponent,
  ],
  templateUrl: './alert-threshold-table.component.html',
  styleUrl: './alert-threshold-table.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AlertThresholdTableComponent {
  /** Configured alert thresholds list. */
  readonly thresholds = input<AlertThreshold[]>([]);

  /** Names of the courses by id: a course is shown by its name, never by its id. */
  readonly courseNames = input<ReadonlyMap<string, string>>(new Map());

  /** Emitted when the user requests editing a threshold. */
  readonly edit = output<AlertThreshold>();

  /** Emitted when the user requests deleting a threshold. */
  readonly delete = output<AlertThreshold>();

  /** Columns of the thresholds table. */
  readonly columns: GenericTableColumn[] = [
    { key: 'indicator', header: 'Indicador' },
    { key: 'scope', header: 'Alcance (curso)' },
    { key: 'range', header: 'Rango aceptable' },
    { key: 'status', header: 'Estado' },
    { key: 'actions', header: 'Acciones', align: 'right', width: '6rem' },
  ];

  readonly rowActions = ROW_ACTIONS;

  /**
   * Runs the action picked in a row's menu.
   *
   * @param index position of the threshold in the input list.
   * @param item the picked menu item.
   */
  onAction(index: number, item: GenericMenuItem): void {
    if (item.id === 'edit') {
      this.onEdit(index);
    } else if (item.id === 'delete') {
      this.onDelete(index);
    }
  }

  /** Rows of the table: simple values, plus the position of the threshold in the input. */
  readonly rows = computed<GenericTableRow[]>(() =>
    this.thresholds().map((threshold, index) => ({
      index,
      name: this.getIndicatorLabel(threshold),
      course: threshold.courseId
        ? (this.courseNames().get(threshold.courseId) ?? UNNAMED_COURSE)
        : '',
      range: this.formatRange(threshold),
      enabled: threshold.enabled,
    })),
  );

  /**
   * Asks to edit the threshold at a row position.
   *
   * @param index position of the threshold in the input list.
   */
  onEdit(index: unknown): void {
    const threshold = this.thresholds()[Number(index)];
    if (threshold) {
      this.edit.emit(threshold);
    }
  }

  /**
   * Asks to delete the threshold at a row position.
   *
   * @param index position of the threshold in the input list.
   */
  onDelete(index: unknown): void {
    const threshold = this.thresholds()[Number(index)];
    if (threshold) {
      this.delete.emit(threshold);
    }
  }

  /**
   * Resolves the Spanish user-facing label for the given indicator.
   */
  getIndicatorLabel(threshold: AlertThreshold): string {
    return ALERT_INDICATOR_LABELS[threshold.indicator] ?? threshold.indicator;
  }

  /**
   * Formats the min/max boundary range with units.
   */
  formatRange(threshold: AlertThreshold): string {
    const unit = ALERT_INDICATOR_UNITS[threshold.indicator] ?? '';
    const min = threshold.minValue != null ? `${threshold.minValue} ${unit}` : 'Sin mín.';
    const max = threshold.maxValue != null ? `${threshold.maxValue} ${unit}` : 'Sin máx.';
    return `${min} — ${max}`;
  }
}
