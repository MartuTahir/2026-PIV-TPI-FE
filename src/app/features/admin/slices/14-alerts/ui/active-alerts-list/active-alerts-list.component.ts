import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericBadge, GenericButton, GenericCard, GenericEmptyState } from '@2026-p4-fe/ui';

import {
  ALERT_INDICATOR_LABELS,
  ALERT_INDICATOR_UNITS,
  Alert,
} from '../../data-access/alerts.models';
import { formatAlertDescription } from '../../data-access/alerts-formatter';

/**
 * Presentational component rendering the list of active/resolved internal alerts.
 */
@Component({
  selector: 'app-active-alerts-list',
  standalone: true,
  imports: [DatePipe, GenericBadge, GenericButton, GenericCard, GenericEmptyState],
  templateUrl: './active-alerts-list.component.html',
  styleUrl: './active-alerts-list.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ActiveAlertsListComponent {
  /** Internal alerts list. */
  readonly alerts = input<Alert[]>([]);

  /** Emitted when an administrator requests manual resolution of an alert. */
  readonly resolve = output<Alert>();

  /**
   * Resolves the human-readable label in Spanish for the breached indicator.
   */
  getIndicatorLabel(alert: Alert): string {
    return ALERT_INDICATOR_LABELS[alert.indicator] ?? alert.indicator;
  }

  /**
   * Formats the current breach metric value with appropriate unit.
   */
  formatValue(alert: Alert): string {
    const unit = ALERT_INDICATOR_UNITS[alert.indicator] ?? '';
    return unit ? `${alert.currentValue} ${unit}` : `${alert.currentValue}`;
  }

  /**
   * Translates and formats the technical alert details into a friendly Spanish description.
   */
  getAlertDescription(alert: Alert): string {
    return formatAlertDescription(alert);
  }
}
