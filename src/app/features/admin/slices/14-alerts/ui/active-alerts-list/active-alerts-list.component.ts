import { DatePipe } from '@angular/common';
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
  GenericButton,
  GenericCard,
  GenericEmptyState,
  GenericInput,
} from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../../../core/i18n';
import { CoursePickerComponent } from '../../../../ui/course-picker/course-picker.component';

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

/** Value of the course filter for the alerts that belong to no course (the whole platform). */
export const PLATFORM_ONLY = '__platform__';

/**
 * Presentational component rendering the list of active/resolved internal alerts.
 * Supports homogeneous cards layout, a search by name and a filter by course (S3-29 / HU23).
 */
@Component({
  selector: 'app-active-alerts-list',
  standalone: true,
  imports: [
    CoursePickerComponent,
    DatePipe,
    GenericBadge,
    GenericButton,
    GenericCard,
    GenericEmptyState,
    GenericInput,
  ],
  templateUrl: './active-alerts-list.component.html',
  styleUrl: './active-alerts-list.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ActiveAlertsListComponent {
  private readonly i18n = inject(I18nPort);

  /** Internal alerts list. */
  readonly alerts = input<Alert[]>([]);

  /** Names of the courses by id: a course is shown and searched by its name, never by its id. */
  readonly courseNames = input<ReadonlyMap<string, string>>(new Map());

  /** Search filter for alert name or indicator. */
  readonly searchName = signal('');

  /** Course picked in the filter: empty for every course, {@link PLATFORM_ONLY}, or a course id. */
  readonly courseFilter = signal('');

  /** Courses that have alerts: the only ones the filter offers. */
  readonly courseIds = computed(() => [
    ...new Set(this.alerts().flatMap(alert => (alert.courseId ? [alert.courseId] : []))),
  ]);

  /** "Only the platform" is offered when some alert belongs to no course. */
  readonly platformOption = computed(() => {
    this.i18n.lang();
    return this.alerts().some(alert => !alert.courseId)
      ? [{ value: PLATFORM_ONLY, label: this.i18n.t('admin.courseCatalog.platformOnly') }]
      : [];
  });

  /** Texts of the course filter, in the active language. */
  readonly filterTexts = computed(() => {
    this.i18n.lang();
    return {
      label: this.i18n.t('admin.courseCatalog.filterLabel'),
      all: this.i18n.t('admin.courseCatalog.allCourses'),
    };
  });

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
    const course = this.courseFilter();

    if (!nameQuery && !course) {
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

      const matchesCourse =
        !course || (course === PLATFORM_ONLY ? !alert.courseId : alert.courseId === course);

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
