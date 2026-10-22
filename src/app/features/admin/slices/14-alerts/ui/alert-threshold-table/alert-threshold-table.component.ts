import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericEmptyState,
  GenericTable,
  GenericTableAction,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n';
import {
  ALERT_INDICATOR_LABELS,
  ALERT_INDICATOR_UNITS,
  AlertThreshold,
} from '../../data-access/alerts.models';

/** Said of a course whose name nobody could read, instead of showing a piece of its id. */
const UNNAMED_COURSE = 'Curso sin nombre';

/** Actions of every row, in the table's three-dots menu; a constant so it is not rebuilt each pass. */
const ROW_ACTIONS: GenericTableAction[] = [
  { id: 'edit', label: 'Editar' },
  { id: 'delete', label: 'Eliminar', danger: true },
];

/**
 * Presentational component rendering the list/table of configurable alert thresholds.
 * Shows 10 rows per page with built-in horizontal pagination and resilient row tracking.
 */
@Component({
  selector: 'app-alert-threshold-table',
  standalone: true,
  imports: [GenericBadge, GenericButton, GenericEmptyState, GenericTable, GenericTableCell, TPipe],
  templateUrl: './alert-threshold-table.component.html',
  styleUrl: './alert-threshold-table.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AlertThresholdTableComponent {
  /** Configured alert thresholds list. */
  readonly thresholds = input<AlertThreshold[]>([]);

  /** Names of the courses by id: a course is shown by its name, never by its id. */
  readonly courseNames = input<ReadonlyMap<string, string>>(new Map());

  /** Emitted when the user requests creating a threshold from the empty state. */
  readonly create = output<void>();

  /** Emitted when the user requests editing a threshold. */
  readonly edit = output<AlertThreshold>();

  /** Emitted when the user requests deleting a threshold. */
  readonly delete = output<AlertThreshold>();

  /** Columns of the thresholds table. */
  readonly columns: GenericTableColumn[] = [
    { key: 'indicator', header: 'Indicador', sortable: true },
    { key: 'scope', header: 'Alcance (curso)', sortable: true },
    { key: 'range', header: 'Rango aceptable' },
    { key: 'status', header: 'Estado', sortable: true },
  ];

  readonly rowActions = ROW_ACTIONS;

  /**
   * Runs the action picked in a row's menu.
   *
   * @param row generic table row containing the threshold id.
   * @param item the picked menu action.
   */
  onAction(row: GenericTableRow, item: GenericTableAction): void {
    const id = row['id'] as string;
    const threshold =
      this.thresholds().find(t => t.id === id) ?? this.thresholds()[Number(row['index'])];

    if (!threshold) {
      return;
    }

    if (item.id === 'edit') {
      this.edit.emit(threshold);
    } else if (item.id === 'delete') {
      this.delete.emit(threshold);
    }
  }

  /** Rows of the table: simple values, plus the id and position of the threshold in the input. */
  readonly rows = computed<GenericTableRow[]>(() =>
    this.thresholds().map((threshold, index) => ({
      index,
      id: threshold.id,
      indicator: this.getIndicatorLabel(threshold),
      name: this.getIndicatorLabel(threshold),
      scope: threshold.courseId
        ? (this.courseNames().get(threshold.courseId) ?? UNNAMED_COURSE)
        : 'Global (plataforma)',
      course: threshold.courseId
        ? (this.courseNames().get(threshold.courseId) ?? UNNAMED_COURSE)
        : '',
      range: this.formatRange(threshold),
      status: threshold.enabled ? 'Activo' : 'Deshabilitado',
      enabled: threshold.enabled,
    })),
  );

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
