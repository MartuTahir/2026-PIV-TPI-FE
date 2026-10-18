import { formatDate, formatNumber } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import {
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericSkeleton,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { describeCalibrationError } from '../../../../data-access/calibration-facade';
import {
  CalibrationRun,
  DimensionError,
  readDimensionErrors,
  readRunDate,
  readRunId,
  readRunMae,
  readRunVerdict,
  readScalarFields,
  toCalibrationRuns,
} from '../../data-access/calibration-run.models';
import { CalibrationRunsService } from '../../data-access/calibration-runs.service';
import { CalibrationVerdictBadgeComponent } from '../../ui/calibration-verdict-badge/calibration-verdict-badge.component';

/** Local-time format of the run dates, readable and unambiguous in Spanish UI. */
const RUN_DATE_FORMAT = 'dd/MM/yyyy HH:mm';

/** Score format: one to two decimals. */
const SCORE_FORMAT = '1.0-2';

/** Run fields already rendered in the card, hidden from the generic detail list. */
const RENDERED_RUN_KEYS = [
  'id',
  'runId',
  'run_id',
  'state',
  'verdict',
  'status',
  'mae',
  'maeFinal',
  'mae_final',
  'errorsByDimension',
  'errors_by_dimension',
  'errors',
  'createdAt',
  'created_at',
];

/**
 * Golden set runs page (S13, HU06): the ADMIN starts an institutional (base)
 * calibration of the evaluator candidate and sees the runs and their
 * per-dimension errors. llm-service (T07) runs the calibration.
 */
@Component({
  selector: 'app-golden-set-runs-page',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    GenericTitle,
    CalibrationVerdictBadgeComponent,
    TPipe,
  ],
  templateUrl: './golden-set-runs-page.component.html',
  styleUrl: './golden-set-runs-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoldenSetRunsPageComponent {
  private readonly service = inject(CalibrationRunsService);
  private readonly locale = inject(LOCALE_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nPort);

  /** Sequence of the last detail request, to drop out-of-order responses. */
  private detailRequestId = 0;

  /** Reactive query of the calibration runs (raw free object). */
  readonly runs = this.service.runsResource();

  /** Columns of the runs table. */
  readonly runColumns = computed<GenericTableColumn[]>(() => [
    { key: 'verdict', header: this.column('state') },
    { key: 'mae', header: this.column('mae') },
    { key: 'date', header: this.column('date') },
    { key: 'id', header: this.column('id') },
    { key: 'actions', header: '' },
  ]);

  /** Columns of the per-dimension errors table. */
  readonly dimensionColumns = computed<GenericTableColumn[]>(() => [
    { key: 'dimension', header: this.column('dimension') },
    { key: 'value', header: this.column('error') },
  ]);

  /** Columns of the other-fields table. */
  readonly fieldColumns = computed<GenericTableColumn[]>(() => [
    { key: 'key', header: this.column('field') },
    { key: 'value', header: this.column('value') },
  ]);

  /** Normalized run rows for the table. */
  readonly runRows = computed<CalibrationRun[]>(() => toCalibrationRuns(this.runs.value()));

  /** Rows of the runs table: simple values, plus the position of the run in `runRows`. */
  readonly tableRows = computed<GenericTableRow[]>(() =>
    this.runRows().map((run, index) => ({
      index,
      verdict: this.verdictOf(run),
      mae: this.maeOf(run),
      date: this.dateOf(run),
      id: this.idOf(run),
    })),
  );

  /** Mapped error of the runs query, when it failed. */
  readonly loadError = computed<string | null>(() => {
    const error = this.runs.error();
    return error ? this.messageOf(error) : null;
  });

  /** Run selected for the per-dimension detail. */
  readonly selectedRun = signal<CalibrationRun | null>(null);

  /** Last operation error, shown as a callout. */
  readonly errorMessage = signal<string | null>(null);

  /** Confirmation shown after starting a run. */
  readonly successMessage = signal<string | null>(null);

  /** Whether a start request is in flight. */
  readonly isStarting = signal(false);

  /** Per-dimension errors of the selected run. */
  readonly selectedDimensionErrors = computed<DimensionError[]>(() => {
    const run = this.selectedRun();
    return run ? readDimensionErrors(run) : [];
  });

  /** Rows of the per-dimension errors table. */
  readonly dimensionRows = computed<GenericTableRow[]>(() =>
    this.selectedDimensionErrors().map(error => ({
      dimension: error.dimension,
      value: this.formatValue(error.value),
    })),
  );

  /** Rows of the other-fields table. */
  readonly fieldRows = computed<GenericTableRow[]>(() =>
    this.selectedOtherFields().map(field => ({ key: field.key, value: field.value })),
  );

  /** Scalar fields of the selected run not already shown in the card. */
  readonly selectedOtherFields = computed<{ key: string; value: string }[]>(() => {
    const run = this.selectedRun();
    return run ? readScalarFields(run, RENDERED_RUN_KEYS) : [];
  });

  /**
   * Starts an institutional calibration. No fields: T07 calibrates the evaluator
   * candidate with the institutional profile.
   */
  startCalibration(): void {
    this.errorMessage.set(null);
    this.successMessage.set(null);
    this.isStarting.set(true);
    this.service
      .startRun()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.isStarting.set(false);
          this.runs.reload();
          this.successMessage.set(this.i18n.t('admin.calibration.runs.started'));
        },
        error: error => {
          this.isStarting.set(false);
          this.errorMessage.set(this.messageOf(error));
        },
      });
  }

  /**
   * Reloads the runs list after a transient failure.
   */
  reloadRuns(): void {
    this.errorMessage.set(null);
    this.runs.reload();
  }

  /**
   * Opens the detail of the run at a position of the runs table.
   *
   * @param index position of the run in `runRows`.
   */
  showDetailAt(index: unknown): void {
    const run = this.runRows()[Number(index)];
    if (run) {
      this.showDetail(run);
    }
  }

  /**
   * Loads the per-dimension detail of a run. A newer call wins: responses that
   * arrive after a later click are dropped.
   *
   * @param run the run to inspect.
   */
  showDetail(run: CalibrationRun): void {
    const runId = readRunId(run);
    if (!runId) {
      this.errorMessage.set(this.i18n.t('admin.calibration.errors.noRunId'));
      return;
    }
    const requestId = ++this.detailRequestId;
    this.errorMessage.set(null);
    this.selectedRun.set(null);
    this.service
      .getRun(runId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: detail => {
          if (requestId === this.detailRequestId) {
            this.selectedRun.set(detail as CalibrationRun);
          }
        },
        error: error => {
          if (requestId === this.detailRequestId) {
            this.errorMessage.set(this.messageOf(error));
          }
        },
      });
  }

  /**
   * Verdict to render for a run, with a stable fallback for the open schema.
   *
   * @param run the run.
   * @returns the verdict, or a translated fallback.
   */
  verdictOf(run: CalibrationRun): string {
    return readRunVerdict(run) ?? this.i18n.t('admin.calibration.runs.noState');
  }

  /**
   * Id of a run, for tracking and display.
   *
   * @param run the run.
   * @returns the id, or a dash when it is absent.
   */
  idOf(run: CalibrationRun): string {
    return readRunId(run) ?? '—';
  }

  /**
   * Formats the MAE of a run, or a dash when T07 does not send it.
   *
   * @param run the run.
   * @returns the formatted MAE.
   */
  maeOf(run: CalibrationRun): string {
    const mae = readRunMae(run);
    return mae === undefined ? '—' : formatNumber(mae, this.locale, SCORE_FORMAT);
  }

  /**
   * Formats a run date in local time, or a dash when T07 does not send it.
   *
   * @param run the run.
   * @returns the formatted date.
   */
  dateOf(run: CalibrationRun): string {
    const iso = readRunDate(run);
    return iso ? formatDate(iso, RUN_DATE_FORMAT, this.locale) : '—';
  }

  /**
   * Formats an unknown per-dimension error value.
   *
   * @param value the value.
   * @returns the value as text.
   */
  formatValue(value: unknown): string {
    return typeof value === 'number'
      ? formatNumber(value, this.locale, SCORE_FORMAT)
      : String(value);
  }

  /**
   * Header of a table column in the active language.
   *
   * @param key column key under `admin.calibration.runs.columns`.
   * @returns the header.
   */
  private column(key: string): string {
    return this.i18n.t(`admin.calibration.runs.columns.${key}`);
  }

  /**
   * Readable message of an unknown error, with the detail llm-service sent when it
   * adds something.
   *
   * @param error the thrown value.
   * @returns the message.
   */
  private messageOf(error: unknown): string {
    const notice = describeCalibrationError(error, this.i18n);
    return notice.detail ? `${notice.message} ${notice.detail}` : notice.message;
  }
}
