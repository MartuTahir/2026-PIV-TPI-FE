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
import { Subscription } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericDataItem,
  GenericDataList,
  GenericDrawer,
  GenericEmptyState,
  GenericSkeleton,
  GenericTable,
  GenericTableAction,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  GenericTextarea,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { PageComponent } from '../../../../../../core/layout/page/page.component';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import { pollEvery } from '../../../../../../core/utils/poll-every';
import { describeCalibrationError } from '../../../../data-access/calibration-facade';
import {
  CalibrationRun,
  DimensionError,
  EvaluatorCandidate,
  readDimensionErrors,
  readEvaluatorPromotion,
  readRunDate,
  readRunId,
  readRunMae,
  readRunNumber,
  readRunText,
  readRunVerdict,
  toCalibrationRuns,
  toEvaluatorCandidate,
  toEvaluatorCandidates,
} from '../../data-access/calibration-run.models';
import { CalibrationRunsService } from '../../data-access/calibration-runs.service';
import { CalibrationVerdictBadgeComponent } from '../../ui/calibration-verdict-badge/calibration-verdict-badge.component';
import { GOLDEN_SET_RUNS_HELP_TOPICS } from '../../help-topics';

/** Local-time format of the run dates, readable and unambiguous in Spanish UI. */
const RUN_DATE_FORMAT = 'dd/MM/yyyy HH:mm';

/** Score format: one to two decimals. */
const SCORE_FORMAT = '1.0-2';

/**
 * Code llm-service writes on a run that finished without meeting the calibration limits (MAE of
 * 5 or less and no single error above 10). The run is FAILED, like one that did not finish, but it
 * did judge the model: it is "Desaprobado", not "Con error".
 */
export const NOT_PASSED_CODE = 'PAR14_NOT_MET';

/** Time between refreshes of the runs list while a run has not finished yet. */
export const RUNS_REFRESH_MS = 5000;

/** Refreshes to wait for a started run to be listed before giving up on it (one minute). */
export const STARTED_RUN_MAX_WAITS = 12;

/** States llm-service gives a run that has not finished: QUEUED until a worker takes it, then RUNNING. */
const UNFINISHED_STATES: ReadonlySet<string> = new Set(['QUEUED', 'RUNNING']);

/** Promotion states with their own text; any other one is shown as it came, never as a key. */
const PROMOTION_STATES: ReadonlySet<string> = new Set(['PROMOTED', 'ACTIVATED', 'FAILED', 'NONE']);

/** A candidate llm-service never takes as the calibration target (409 LLM_CANDIDATE_NOT_FOUND). */
const DISABLED_CANDIDATE = 'DISABLED';

/**
 * Golden set runs page (S13, HU06): the ADMIN starts an institutional (base)
 * calibration of the evaluator candidate and sees the runs and their
 * per-dimension errors. llm-service (T07) runs the calibration.
 */
// UI-070/071: runs are compared, not browsed, and a page takes the whole shell width (standards §1, §2).
// ui-review: UI-070 and UI-071 are justified in the line above.
@Component({
  selector: 'app-golden-set-runs-page',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericDataList,
    GenericDrawer,
    GenericEmptyState,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    GenericTextarea,
    GenericTitle,
    PageComponent,
    CalibrationVerdictBadgeComponent,
    HelpHintComponent,
    OverlayFocusDirective,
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
  private readonly permissions = inject(PermissionsService);

  /**
   * Starting a run asks `llm.calibration-admin.write` and the human ADMIN role (`requireHumanAdmin`):
   * a PROFESSOR or GESTOR who reads the runs would only get 403, so they get no button.
   */
  readonly canStart = computed(() => this.permissions.can('startInstitutionalCalibration'));

  protected readonly help = GOLDEN_SET_RUNS_HELP_TOPICS;

  /** Reactive query of the calibration runs (raw free object). */
  readonly runs = this.service.runsResource();
  /**
   * Loading with nothing to show yet. The refresh of unfinished runs reloads the list every few
   * seconds: the table stays on screen meanwhile, instead of turning into the skeleton each time.
   */
  readonly runsFirstLoad = computed(() => this.runs.isLoading() && !this.runs.hasValue());

  /** The models a run can calibrate, the one in use and the one chosen for the next run. */
  readonly candidates = this.service.candidatesResource();
  readonly active = this.service.activeEvaluatorResource();
  readonly target = this.service.calibrationTargetResource();

  readonly candidateList = computed<EvaluatorCandidate[]>(() =>
    this.candidates.error() ? [] : toEvaluatorCandidates(this.candidates.value()),
  );
  readonly activeModel = computed(() =>
    this.active.error() ? null : toEvaluatorCandidate(this.active.value()),
  );
  readonly targetModel = computed(() =>
    this.target.error() ? null : toEvaluatorCandidate(this.target.value()),
  );
  /** A failed load of the evaluator in use or of the target is told apart from "none". */
  readonly modelsFailed = computed(() => !!this.active.error() || !!this.target.error());

  /** Columns of the candidates table; the ⋮ menu of each row chooses or tests the model. */
  readonly candidateColumns = computed<GenericTableColumn[]>(() => [
    { key: 'model', header: this.candidateColumn('model') },
    { key: 'credential', header: this.candidateColumn('credential') },
    { key: 'slot', header: this.candidateColumn('slot'), align: 'right' },
    { key: 'chat', header: this.candidateColumn('chat') },
  ]);

  readonly candidateRows = computed<GenericTableRow[]>(() =>
    this.candidateList().map(item => ({
      id: item.id,
      model: this.modelName(item),
      modelId: item.model_id ?? item.id,
      credential: item.credential_name ?? '',
      slot: item.candidate_slot ?? '',
      chatVerified: !!item.chat_verified_at,
      isTarget: item.id === this.targetModel()?.id,
    })),
  );

  /** While a choice is in flight "choose" is hidden, so a second click is never silently lost. */
  readonly candidateActions = computed<GenericTableAction[]>(() => {
    this.i18n.lang();
    return [
      {
        id: 'select',
        label: this.i18n.t('admin.calibration.runs.candidates.select'),
        hidden: this.selecting() !== null,
      },
      { id: 'chat', label: this.i18n.t('admin.calibration.runs.candidates.testChat') },
    ];
  });

  /** The candidate the test chat drawer is open for; null closes it. */
  readonly chatFor = signal<EvaluatorCandidate | null>(null);
  readonly chatMessage = signal('');
  readonly chatAnswer = signal<{ text: string; input: number; output: number } | null>(null);
  readonly chatBusy = signal(false);
  readonly chatError = signal(false);
  /** The candidate being chosen for the next run; null when no choice is in flight. */
  readonly selecting = signal<EvaluatorCandidate | null>(null);
  /** The test message in flight; dropped when its drawer closes so no other drawer shows it. */
  private chatRequest: Subscription | null = null;

  /** Columns of the runs table. */
  readonly runColumns = computed<GenericTableColumn[]>(() => [
    { key: 'verdict', header: this.column('state') },
    { key: 'mae', header: this.column('mae') },
    { key: 'date', header: this.column('date') },
    // ui-review: UI-044; one action is a ghost sm button in its cell (standards.md §2), named per run.
    { key: 'actions', header: this.column('actions'), align: 'right' },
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
    })),
  );

  /** Mapped error of the runs query, when it failed. */
  readonly loadError = computed<string | null>(() => {
    const error = this.runs.error();
    return error ? this.messageOf(error) : null;
  });

  /** Id of the run whose per-dimension detail is open; null when the drawer is closed. */
  readonly selectedRunId = signal<string | null>(null);

  /** Detail of the selected run. The resource drops responses for a previous id on its own. */
  readonly runDetail = this.service.runResource(this.selectedRunId);

  /** Run selected for the per-dimension detail, once its detail has loaded. */
  readonly selectedRun = computed<CalibrationRun | null>(() => {
    if (!this.selectedRunId() || this.runDetail.isLoading() || this.runDetail.error()) {
      return null;
    }
    return (this.runDetail.value() as CalibrationRun | undefined) ?? null;
  });

  /** Mapped error of the detail read, when it failed. */
  readonly detailError = computed<string | null>(() => {
    const error = this.runDetail.error();
    return this.selectedRunId() && error ? this.messageOf(error) : null;
  });

  /** Last operation error. */
  readonly errorMessage = signal<string | null>(null);

  /** Expected evaluator unavailability is a warning; other failures remain errors. */
  readonly errorTone = signal<'warning' | 'danger'>('danger');

  /** Error shown as a callout: the last operation one, or else the detail read one. */
  readonly calloutMessage = computed<string | null>(
    () => this.errorMessage() ?? this.detailError(),
  );

  /** Tone of the callout; a failed detail read is always an error. */
  readonly calloutTone = computed<'warning' | 'danger'>(() =>
    this.errorMessage() ? this.errorTone() : 'danger',
  );

  /** Confirmation shown after starting a run. */
  readonly successMessage = signal<string | null>(null);

  /** Whether a start request is in flight. */
  readonly isStarting = signal(false);

  /** Id of the last run started from this page, as the start answer reported it. */
  private readonly startedRunId = signal<string | null>(null);

  /**
   * Whether the list is still behind llm-service: a run is queued or running, or the run just
   * started is not listed yet. The start answers 202 and the run advances in the background, so
   * one reload after it left the table frozen in QUEUED while the detail showed the progress.
   */
  readonly hasUnfinishedRuns = computed<boolean>(() => {
    const rows = this.runRows();
    const started = this.startedRunId();
    return (
      rows.some(run => UNFINISHED_STATES.has(readRunVerdict(run) ?? '')) ||
      (started !== null && !rows.some(run => readRunId(run) === started))
    );
  });

  /** Refreshes that found the started run still missing from the list. */
  private startedRunWaits = 0;

  constructor() {
    // Refreshes the list until every run finished. pollEvery skips the ticks while the tab is
    // hidden or a load is in flight, and stops when the page is destroyed.
    // ponytail: fixed interval; switch to backoff or server push if many admins watch long runs.
    pollEvery(() => this.refreshUnfinishedRuns(), {
      intervalMs: RUNS_REFRESH_MS,
      isBusy: () => this.runs.isLoading(),
    });
  }

  /**
   * One tick of the refresh: reads the list again while it is behind llm-service. A failed load
   * stops it (the retry callout takes over). The started run is forgotten once it is listed, or
   * after {@link STARTED_RUN_MAX_WAITS} refreshes without it, so a run the list never shows does
   * not keep the page asking forever.
   */
  private refreshUnfinishedRuns(): void {
    // `error()` first: `value()` throws while the query is in error.
    if (this.runs.error()) {
      return;
    }
    const started = this.startedRunId();
    if (started !== null) {
      const listed = this.runRows().some(run => readRunId(run) === started);
      if (listed || this.startedRunWaits >= STARTED_RUN_MAX_WAITS) {
        this.startedRunId.set(null);
      } else {
        this.startedRunWaits++;
      }
    }
    if (this.hasUnfinishedRuns()) {
      this.runs.reload();
    }
  }

  /** Per-dimension errors of the selected run. */
  readonly selectedDimensionErrors = computed<DimensionError[]>(() => {
    const run = this.selectedRun();
    return run ? readDimensionErrors(run) : [];
  });

  /** Label–value pairs of the per-dimension errors of the selected run. */
  readonly dimensionItems = computed<GenericDataItem[]>(() =>
    this.selectedDimensionErrors().map(error => ({
      label: error.dimension,
      value: this.formatValue(error.value),
    })),
  );

  /** Label–value pairs with the key facts of the selected run. */
  readonly facts = computed<GenericDataItem[]>(() => {
    const run = this.selectedRun();
    if (!run) {
      return [];
    }
    const maxError = readRunNumber(run, 'maxIndividualError', 'max_individual_error');
    const finished = readRunText(run, 'finishedAt', 'finished_at');
    const promotion = readEvaluatorPromotion(run);
    const promotionFact: GenericDataItem[] = promotion
      ? [
          {
            label: this.i18n.t('admin.calibration.runs.promotion.label'),
            value: this.i18n.t(
              `admin.calibration.runs.promotion.${
                PROMOTION_STATES.has(promotion.state) ? promotion.state : 'UNKNOWN'
              }`,
              { reason: promotion.reason_code ?? '', state: promotion.state },
            ),
          },
        ]
      : [];
    return [
      ...promotionFact,
      { label: this.fact('mae'), value: this.maeOf(run) },
      {
        label: this.fact('maxError'),
        value: maxError === undefined ? null : formatNumber(maxError, this.locale, SCORE_FORMAT),
      },
      { label: this.fact('started'), value: this.dateOf(run) },
      {
        label: this.fact('finished'),
        value: finished ? formatDate(finished, RUN_DATE_FORMAT, this.locale) : null,
      },
    ];
  });

  /**
   * Starts an institutional calibration. No fields: T07 calibrates the evaluator
   * candidate with the institutional profile.
   */
  startCalibration(): void {
    this.errorMessage.set(null);
    this.errorTone.set('danger');
    this.successMessage.set(null);
    this.isStarting.set(true);
    this.service
      .startRun()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: started => {
          this.isStarting.set(false);
          this.startedRunWaits = 0;
          this.startedRunId.set(started ? (readRunId(started) ?? null) : null);
          this.runs.reload();
          this.successMessage.set(this.i18n.t('admin.calibration.runs.started'));
        },
        error: (error: unknown) => {
          this.isStarting.set(false);
          const notice = describeCalibrationError(error, this.i18n, 'start');
          this.errorMessage.set(notice.message);
          this.errorTone.set(notice.expected ? 'warning' : 'danger');
        },
      });
  }

  /**
   * A row action of the candidates table: choose the model for the next run, or test its chat.
   *
   * @param row the candidate's row.
   * @param action the picked entry.
   */
  onCandidateAction(row: GenericTableRow, action: GenericTableAction): void {
    const candidate = this.candidateList().find(item => item.id === row['id']);
    if (!candidate) {
      return;
    }
    if (action.id === 'select') {
      this.select(candidate);
    } else if (action.id === 'chat') {
      this.openChat(candidate);
    }
  }

  /** Makes the candidate the one the next run calibrates; a disabled one is refused here. */
  select(candidate: EvaluatorCandidate): void {
    if (this.selecting()) {
      return;
    }
    this.errorMessage.set(null);
    this.successMessage.set(null);
    if (candidate.state === DISABLED_CANDIDATE) {
      this.errorMessage.set(this.i18n.t('admin.calibration.runs.candidates.selectDisabled'));
      return;
    }
    this.selecting.set(candidate);
    this.service
      .selectForCalibration(candidate.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.selecting.set(null);
          this.target.reload();
          this.candidates.reload();
          this.successMessage.set(this.i18n.t('admin.calibration.runs.candidates.selected'));
        },
        error: () => {
          this.selecting.set(null);
          this.errorMessage.set(this.i18n.t('admin.calibration.runs.candidates.selectError'));
        },
      });
  }

  openChat(candidate: EvaluatorCandidate): void {
    this.dropChatRequest();
    this.chatMessage.set('');
    this.chatAnswer.set(null);
    this.chatError.set(false);
    this.chatFor.set(candidate);
  }

  closeChat(): void {
    this.dropChatRequest();
    this.chatFor.set(null);
  }

  /** Reloads the evaluator in use and the calibration target after a failure. */
  reloadModels(): void {
    this.active.reload();
    this.target.reload();
  }

  /** Sends the test message; a reply verifies the candidate's chat, so the list refreshes. */
  sendChat(): void {
    const candidate = this.chatFor();
    const message = this.chatMessage().trim();
    if (!candidate || !message || this.chatBusy()) {
      return;
    }
    this.chatBusy.set(true);
    this.chatError.set(false);
    this.chatAnswer.set(null);
    this.chatRequest = this.service
      .chat(candidate.id, message)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: answer => {
          this.chatBusy.set(false);
          const record =
            answer !== null && typeof answer === 'object'
              ? (answer as Record<string, unknown>)
              : {};
          this.chatAnswer.set({
            text: typeof record['text'] === 'string' ? record['text'] : '',
            input: typeof record['input_tokens'] === 'number' ? record['input_tokens'] : 0,
            output: typeof record['output_tokens'] === 'number' ? record['output_tokens'] : 0,
          });
          this.candidates.reload();
        },
        error: () => {
          this.chatBusy.set(false);
          this.chatError.set(true);
        },
      });
  }

  private dropChatRequest(): void {
    this.chatRequest?.unsubscribe();
    this.chatRequest = null;
    this.chatBusy.set(false);
  }

  /** @param candidate a model @returns "key · model" as the admin recognizes it */
  modelName(candidate: EvaluatorCandidate | null): string {
    if (!candidate) {
      return this.i18n.t('admin.calibration.runs.candidates.none');
    }
    const model = candidate.model_id ?? candidate.id;
    return candidate.credential_name ? `${candidate.credential_name} · ${model}` : model;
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
    if (typeof index !== 'number') {
      return;
    }
    const run = this.runRows()[index];
    if (run) {
      this.showDetail(run);
    }
  }

  /**
   * Opens the per-dimension detail of a run. The detail resource is keyed by
   * the selected id, so a newer click wins over a response still in flight.
   * Selecting the same run again retries its read.
   *
   * @param run the run to inspect.
   */
  showDetail(run: CalibrationRun): void {
    const runId = readRunId(run);
    if (!runId) {
      this.errorTone.set('danger');
      this.errorMessage.set(this.i18n.t('admin.calibration.errors.noRunId'));
      return;
    }
    this.errorMessage.set(null);
    this.errorTone.set('danger');
    if (this.selectedRunId() === runId) {
      this.runDetail.reload();
      return;
    }
    this.selectedRunId.set(runId);
  }

  /** Closes the detail drawer; a response still in flight is dropped. */
  closeDetail(): void {
    this.selectedRunId.set(null);
  }

  /**
   * Verdict to render for a run, with a stable fallback for the open schema. A
   * run that FAILED and carries an explicit failure detail did not get
   * judged, so it reads `ERROR` ("Con error") instead of "Desaprobado", which would
   * blame the model. The exception is {@link NOT_PASSED_CODE}: llm-service also
   * explains a run that finished and missed the limits, and that one is
   * "Desaprobado". A missing MAE alone never reclassifies a run.
   *
   * @param run the run.
   * @returns the verdict, or a translated fallback.
   */
  verdictOf(run: CalibrationRun): string {
    const verdict = readRunVerdict(run);
    if (verdict === 'FAILED' && this.failureOf(run) && !this.missedTheLimits(run)) {
      return 'ERROR';
    }
    return verdict ?? this.i18n.t('admin.calibration.runs.noState');
  }

  /**
   * Title of the reason a run did not get through: why it did not finish, or why it did not pass.
   *
   * @param run the run.
   * @returns the i18n key of the title.
   */
  failureTitleKey(run: CalibrationRun): string {
    return this.missedTheLimits(run)
      ? 'admin.calibration.runs.notPassedTitle'
      : 'admin.calibration.runs.failureTitle';
  }

  /**
   * Whether the run finished and missed the limits of the calibration.
   *
   * @param run the run.
   * @returns true when llm-service reports {@link NOT_PASSED_CODE}.
   */
  private missedTheLimits(run: CalibrationRun): boolean {
    return readRunText(run, 'failureCode', 'failure_code') === NOT_PASSED_CODE;
  }

  /**
   * Plain-language explanation of what a verdict means for the ADMIN.
   *
   * @param run the run.
   * @returns the explanation, or an empty string when the state has none.
   */
  verdictHelp(run: CalibrationRun): string {
    const key = `admin.calibration.runs.help.${this.verdictOf(run)}`;
    const text = this.i18n.t(key);
    return text === key ? '' : text;
  }

  /**
   * Why a run did not finish, as llm-service reports it.
   *
   * @param run the run.
   * @returns the failure text, or undefined when the run did not fail.
   */
  failureOf(run: CalibrationRun): string | undefined {
    return readRunText(run, 'failureDetail', 'failure_detail');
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
   * Label of a detail fact in the active language.
   *
   * @param key fact key under `admin.calibration.runs.facts`.
   * @returns the label.
   */
  private fact(key: string): string {
    return this.i18n.t(`admin.calibration.runs.facts.${key}`);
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
   * Safe message of a failed runs or detail read.
   *
   * @param error the thrown value.
   * @returns the message.
   */
  private messageOf(error: unknown): string {
    return describeCalibrationError(error, this.i18n, 'load').message;
  }

  private candidateColumn(key: string): string {
    return this.i18n.t(`admin.calibration.runs.candidates.columns.${key}`);
  }
}
