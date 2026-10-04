import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';

import { GenericButton, GenericCallout, GenericCheckbox } from '@2026-p4-fe/ui';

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
  TEMPLATE_NAME_REQUIRED_MESSAGE,
  TemplateSaveRequest,
} from '../../data-access/report-builder.models';
import {
  REPORT_CONFIG_ERROR_MESSAGES,
  ReportConfigError,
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
 * signals, emits a validated ReportConfig when the user runs the report and a
 * save request when they keep it as a template; it never calls the backend.
 * Each field follows `preset`, so loading a template refills the form.
 * Text and date fields are native inputs with a `<label for>`: the UI kit's
 * GenericInput draws a label that is not associated with its input, so those
 * fields had no accessible name (WCAG 1.3.1 / 4.1.2).
 */
@Component({
  selector: 'app-report-config-form',
  imports: [GenericButton, GenericCallout, GenericCheckbox],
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

  /** True while a template is being saved, to block a second save. */
  readonly saving = input(false);

  /** Definition to load into the form (a template); a new object refills every field. */
  readonly preset = input<ReportConfig | null>(null);

  /** Emitted with a valid definition when the user runs the report. */
  readonly configSubmitted = output<ReportConfig>();

  /** Emitted with a valid definition and a name when the user saves it as a template. */
  readonly templateSaveRequested = output<TemplateSaveRequest>();

  readonly courseId = linkedSignal(() => this.preset()?.courseId ?? '');
  readonly selectedMetrics = linkedSignal<ReportMetric[]>(() => [
    ...(this.preset()?.metrics ?? []),
  ]);
  readonly groupBy = linkedSignal<ReportDimension[]>(() => [...(this.preset()?.groupBy ?? [])]);
  readonly riskLevels = linkedSignal<RiskLevel[]>(() => [...(this.preset()?.riskLevels ?? [])]);
  /** `date` inputs: `yyyy-MM-dd`, so text order is chronological. */
  readonly from = linkedSignal(() => this.preset()?.from ?? '');
  readonly to = linkedSignal(() => this.preset()?.to ?? '');

  /** Errors are shown only after the first attempt; loading a template starts over. */
  readonly attempted = linkedSignal(() => {
    this.preset();
    return false;
  });

  readonly templateName = signal('');
  readonly templateFavorite = signal(false);
  readonly saveAttempted = signal(false);

  readonly templateNameError = computed(() =>
    this.saveAttempted() && this.templateName().trim() === '' ? TEMPLATE_NAME_REQUIRED_MESSAGE : '',
  );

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

  /** Every rule of the report definition the current choices break. */
  readonly configErrors = computed<ReportConfigError[]>(() => validateReportConfig(this.config()));

  /** Every rule the current definition breaks, as messages for the user. */
  readonly errors = computed<string[]>(() => {
    const messages = this.configErrors().map(error => REPORT_CONFIG_ERROR_MESSAGES[error]);
    if (this.requiresCourse() && this.config().courseId === null) {
      messages.unshift(COURSE_REQUIRED_MESSAGE);
    }
    return messages;
  });

  readonly visibleErrors = computed(() => (this.attempted() ? this.errors() : []));

  /** True once the period error is on screen, to mark the end date as invalid. */
  readonly periodTooLong = computed(
    () => this.attempted() && this.configErrors().includes('PERIOD_TOO_LONG'),
  );

  /** True once the grouping error is on screen, to tie it to the "group by" choices. */
  readonly riskLevelRequired = computed(
    () => this.attempted() && this.configErrors().includes('RISK_LEVEL_REQUIRED'),
  );

  /** Value of the input that fired the event. */
  readValue(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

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

  /** Saves the current definition: it must be runnable and have a name. */
  saveAsTemplate(): void {
    this.attempted.set(true);
    this.saveAttempted.set(true);
    const name = this.templateName().trim();
    if (this.saving() || this.errors().length > 0 || name === '') {
      return;
    }
    this.templateSaveRequested.emit({
      name,
      favorite: this.templateFavorite(),
      config: this.config(),
    });
    this.templateName.set('');
    this.templateFavorite.set(false);
    this.saveAttempted.set(false);
  }
}

/** Adds or removes a value keeping the list free of duplicates. */
function toggle<T>(current: T[], value: T, checked: boolean): T[] {
  const without = current.filter(item => item !== value);
  return checked ? [...without, value] : without;
}
