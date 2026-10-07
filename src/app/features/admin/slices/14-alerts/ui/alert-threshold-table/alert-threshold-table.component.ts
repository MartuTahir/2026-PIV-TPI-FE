import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericBadge, GenericButton, GenericEmptyState } from '@2026-p4-fe/ui';

import {
  ALERT_INDICATOR_LABELS,
  ALERT_INDICATOR_UNITS,
  AlertThreshold,
} from '../../data-access/alerts.models';

/**
 * Presentational component rendering the list/table of configurable alert thresholds.
 */
@Component({
  selector: 'app-alert-threshold-table',
  standalone: true,
  imports: [GenericBadge, GenericButton, GenericEmptyState],
  templateUrl: './alert-threshold-table.component.html',
  styleUrl: './alert-threshold-table.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AlertThresholdTableComponent {
  /** Configured alert thresholds list. */
  readonly thresholds = input<AlertThreshold[]>([]);

  /** Emitted when the user requests editing a threshold. */
  readonly edit = output<AlertThreshold>();

  /** Emitted when the user requests deleting a threshold. */
  readonly delete = output<AlertThreshold>();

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
