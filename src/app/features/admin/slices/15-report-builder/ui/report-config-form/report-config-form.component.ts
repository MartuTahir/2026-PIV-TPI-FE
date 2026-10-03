import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import { GenericButton, GenericCallout, GenericCheckbox, GenericInput } from '@2026-p4-fe/ui';

import {
  ReportConfig,
  ReportDimension,
  ReportMetric,
  RiskLevel,
} from '../../../../data-access/reports.models';
import {
  DIMENSION_LABELS,
  METRIC_LABELS,
  RISK_LEVEL_LABELS,
} from '../../data-access/report-builder.models';
import {
  REPORT_CONFIG_ERROR_MESSAGES,
  validateReportConfig,
} from '../../data-access/report-config.validation';

/** Message shown when a non-ADMIN leaves the course empty (only ADMIN reads the whole platform). */
export const COURSE_REQUIRED_MESSAGE = 'Indicá el curso del reporte.';

const DIMENSIONS: ReportDimension[] = ['WEEK', 'CHALLENGE', 'RISK_LEVEL', 'COURSE'];
const RISK_LEVELS: RiskLevel[] = ['RED', 'YELLOW', 'GREEN'];

/** One checkbox of a closed list, with its label already resolved. */
interface Choice<T extends string> {
  value: T;
  label: string;
}

/**
 * Presentational form of the report builder (15-T8). It keeps the choices in
 * signals and emits a validated ReportConfig when the user runs the report;
 * it never calls the backend.
 */
@Component({
  selector: 'app-report-config-form',
  imports: [GenericButton, GenericCallout, GenericCheckbox, GenericInput],
  templateUrl: './report-config-form.component.html',
  styleUrl: './report-config-form.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportConfigFormComponent {
  /** Metrics the backend offers (GET /reports/metrics). */
  readonly metrics = input.required<ReportMetric[]>();

  /** True for a non-ADMIN: the platform scope (no course) is ADMIN only. */
  readonly requiresCourse = input(false);

  /** True while a report is running, to block a second submit. */
  readonly running = input(false);

  /** Emitted with a valid definition when the user runs the report. */
  readonly configSubmitted = output<ReportConfig>();

  readonly courseId = signal('');
  readonly selectedMetrics = signal<ReportMetric[]>([]);
  readonly groupBy = signal<ReportDimension[]>([]);
  readonly riskLevels = signal<RiskLevel[]>([]);
  /** `date` inputs: `yyyy-MM-dd`, so text order is chronological. */
  readonly from = signal('');
  readonly to = signal('');

  /** Errors are shown only after the first attempt, not while the user starts typing. */
  readonly attempted = signal(false);

  readonly metricChoices = computed<Choice<ReportMetric>[]>(() =>
    this.metrics().map(metric => ({ value: metric, label: METRIC_LABELS[metric] })),
  );

  readonly dimensionChoices: Choice<ReportDimension>[] = DIMENSIONS.map(dimension => ({
    value: dimension,
    label: DIMENSION_LABELS[dimension],
  }));

  readonly riskLevelChoices: Choice<RiskLevel>[] = RISK_LEVELS.map(level => ({
    value: level,
    label: RISK_LEVEL_LABELS[level],
  }));

  /** Definition as the backend receives it; an empty course means the whole platform. */
  readonly config = computed<ReportConfig>(() => ({
    courseId: this.courseId().trim() === '' ? null : this.courseId().trim(),
    metrics: this.selectedMetrics(),
    groupBy: this.groupBy(),
    riskLevels: this.riskLevels(),
    from: this.from(),
    to: this.to(),
  }));

  /** Every rule the current definition breaks, as messages for the user. */
  readonly errors = computed<string[]>(() => {
    const messages = validateReportConfig(this.config()).map(
      error => REPORT_CONFIG_ERROR_MESSAGES[error],
    );
    if (this.requiresCourse() && this.config().courseId === null) {
      messages.unshift(COURSE_REQUIRED_MESSAGE);
    }
    return messages;
  });

  readonly visibleErrors = computed(() => (this.attempted() ? this.errors() : []));

  toggleMetric(metric: ReportMetric, checked: boolean): void {
    this.selectedMetrics.update(current => toggle(current, metric, checked));
  }

  toggleDimension(dimension: ReportDimension, checked: boolean): void {
    this.groupBy.update(current => toggle(current, dimension, checked));
  }

  toggleRiskLevel(level: RiskLevel, checked: boolean): void {
    this.riskLevels.update(current => toggle(current, level, checked));
  }

  submit(): void {
    this.attempted.set(true);
    if (this.running() || this.errors().length > 0) {
      return;
    }
    this.configSubmitted.emit(this.config());
  }
}

/** Adds or removes a value keeping the list free of duplicates. */
function toggle<T>(current: T[], value: T, checked: boolean): T[] {
  const without = current.filter(item => item !== value);
  return checked ? [...without, value] : without;
}
