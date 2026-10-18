import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCard,
  GenericEmptyState,
  GenericInput,
} from '@2026-p4-fe/ui';

import {
  ALERT_INDICATOR_LABELS,
  ALERT_INDICATOR_UNITS,
  Alert,
} from '../../data-access/alerts.models';
import { formatAlertDescription } from '../../data-access/alerts-formatter';

/** Said of a course whose name nobody could read, instead of showing a piece of its id. */
const UNNAMED_COURSE = 'Curso sin nombre';

/** Said of an alert that belongs to no course. */
const GLOBAL_SCOPE = 'Global';

/** Lower case without accents, so "programacion" finds "Programación". */
function plain(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/**
 * Presentational component rendering the list of active/resolved internal alerts.
 * Supports homogeneous cards layout and search filtering by name and course (S3-29 / HU23).
 */
@Component({
  selector: 'app-active-alerts-list',
  standalone: true,
  imports: [DatePipe, GenericBadge, GenericButton, GenericCard, GenericEmptyState, GenericInput],
  templateUrl: './active-alerts-list.component.html',
  styleUrl: './active-alerts-list.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ActiveAlertsListComponent {
  /** Internal alerts list. */
  readonly alerts = input<Alert[]>([]);

  /** Names of the courses by id: a course is shown and searched by its name, never by its id. */
  readonly courseNames = input<ReadonlyMap<string, string>>(new Map());

  /** Search filter for alert name or indicator. */
  readonly searchName = signal('');

  /** Search filter for the name of the course. */
  readonly searchCourse = signal('');

  /** Emitted when an administrator requests manual resolution of an alert. */
  readonly resolve = output<Alert>();

  /** Emitted when a teacher or administrator clicks "Notificar Alumnos" on an alert (HU23 / S3-30). */
  readonly notify = output<Alert>();

  /**
   * Filtered list of alerts matching both name/indicator and course criteria.
   */
  readonly filteredAlerts = computed(() => {
    const allAlerts = this.alerts();
    const nameQuery = this.searchName().trim().toLowerCase();
    const courseQuery = plain(this.searchCourse().trim());

    if (!nameQuery && !courseQuery) {
      return allAlerts;
    }

    return allAlerts.filter(alert => {
      const label = this.getIndicatorLabel(alert).toLowerCase();
      const indicator = alert.indicator.toLowerCase();
      const details = alert.details ? alert.details.toLowerCase() : '';

      const matchesName =
        !nameQuery ||
        label.includes(nameQuery) ||
        indicator.includes(nameQuery) ||
        details.includes(nameQuery);

      const matchesCourse = !courseQuery || plain(this.courseLabel(alert)).includes(courseQuery);

      return matchesName && matchesCourse;
    });
  });

  /** What the card says about the course of an alert: its name, or "Global" with no course. */
  courseLabel(alert: Alert): string {
    return alert.courseId
      ? (this.courseNames().get(alert.courseId) ?? UNNAMED_COURSE)
      : GLOBAL_SCOPE;
  }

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
