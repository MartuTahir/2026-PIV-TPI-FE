import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericEmptyState,
  GenericConfirmModal,
  GenericProgress,
  GenericSkeleton,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTablePaginationLabels,
  GenericTableRow,
  Tone,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { PAGE_SIZE, PAGE_SIZE_OPTIONS, persistedPageSize } from '../../../../core/pagination';
import { ToastService } from '../../../../core/services/toast.service';
import { LeaveConfirmable } from '../../../../core/guards/unsaved-changes.guard';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import {
  errorWithinPar14,
  failureAnswer,
  formatScore,
  GoldenSetVersion,
  isDimension,
  isFinalRun,
  maeWithinPar14,
  MAX_FINAL_MAE,
  MAX_INDIVIDUAL_ERROR,
  nextPollDelay,
  runFailureKey,
  runTone,
  ScoreCorrection,
} from '../../data-access/calibration.models';
import { CalibrationModelsService, relaunchModelOf } from '../../data-access/calibration-models';
import {
  ChallengeCalibrationService,
  CourseCalibrationRunsService,
  CourseGoldenSetsService,
  CourseRubricsService,
  mayRetry,
  QUIET_WIRE,
} from '../../data-access/course-calibration-api';
import {
  CorrectionDraftLeftError,
  GoldenSetCorrectionService,
  PublishUnconfirmedError,
} from '../../data-access/golden-set-correction';
import {
  ScoreReviewModalComponent,
  ScoreReviewTarget,
} from '../../ui/score-review-modal/score-review-modal.component';
import { BackLinkComponent } from '../../../../shared/ui/back-link/back-link.component';

/** A correction waiting to be published, with what the list shows of it. */
export interface PendingCorrection extends ScoreCorrection {
  case_number: number;
  dimension_label: string;
}

/**
 * Detail of one calibration run (`/courses/:cohortId/ai-consumption/calibration/runs/:runId`).
 *
 * Follows the run until it finishes (every 3 s for a minute, then every 10 s), shows its PAR-14
 * numbers and its results case by case. A teacher who can write may correct a human reference
 * score of the Golden Set the run used, with a reason: the corrections are published together as
 * the next version of that Golden Set, and the teacher goes back to start a new calibration with
 * it. Leaving with corrections not yet published asks first. When the Golden Set already has a
 * newer version, the page says so and does not offer corrections, which the backend would refuse.
 * There is no cancel button: a run cannot be cancelled.
 */
@Component({
  selector: 'app-calibration-run-page',
  imports: [
    BackLinkComponent,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericEmptyState,
    GenericConfirmModal,
    GenericProgress,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    RouterLink,
    ScoreReviewModalComponent,
    TPipe,
  ],
  templateUrl: './calibration-run-page.component.html',
  styleUrl: './calibration-run-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:beforeunload)': 'onBeforeUnload($event)' },
})
export class CalibrationRunPageComponent implements LeaveConfirmable {
  protected readonly pageSize = persistedPageSize(
    PAGE_SIZE.list,
    'courses.calibration.run.metrics',
  );
  protected readonly pageSizeOptions = PAGE_SIZE_OPTIONS.list;

  /** Texts of the built-in pager in the active language. */
  protected readonly paginationLabels = computed<GenericTablePaginationLabels>(() => {
    this.i18n.lang();
    const t = (key: string): string => this.i18n.t(`common.pagination.${key}`);
    return {
      showingLabel: t('showing'),
      ofLabel: t('of'),
      pageSizeLabel: t('pageSize'),
      navLabel: t('nav'),
      previousLabel: t('previous'),
      nextLabel: t('next'),
      pageLabel: t('page'),
    };
  });

  private readonly facade = inject(CohortContextFacade);
  private readonly runsApi = inject(CourseCalibrationRunsService);
  private readonly challengeApi = inject(ChallengeCalibrationService);
  private readonly goldenSetsApi = inject(CourseGoldenSetsService);
  private readonly rubricsApi = inject(CourseRubricsService);
  private readonly modelsApi = inject(CalibrationModelsService);
  private readonly corrections = inject(GoldenSetCorrectionService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);
  private readonly regionalFormat = inject(RegionalFormatService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  /** Route param. */
  readonly runId = input.required<string>();

  readonly maxMae = MAX_FINAL_MAE;
  readonly maxError = MAX_INDIVIDUAL_ERROR;
  readonly courseId = computed(() => this.facade.cohort()?.id);
  /** The models a relaunch may use: the run's own, while it is still offered. */
  private readonly models = this.modelsApi.modelsResource(() => this.courseId());
  /** The models answered (or failed): publishing waits, so a slow read is not told as a failure. */
  readonly modelsReady = computed(() => !!this.models.value() || !!this.models.error());
  /** The page shows a failed read of the run and of its metrics itself. */
  readonly run = this.challengeApi.runResource(() => {
    const courseId = this.courseId();
    return courseId ? { courseId, runId: this.runId() } : undefined;
  }, QUIET_WIRE);

  readonly current = computed(() => this.run.value());
  /**
   * A finished run cannot be edited nor cancelled: changing it means calibrating again. The
   * wizard opens with this run's versions selected, for the teacher to change one of them.
   */
  readonly recalibrateParams = computed(() => {
    const run = this.current();
    return run && isFinalRun(run.state) && this.facade.canWrite()
      ? {
          // The launch screen opens with this rubric chosen (the wizard it used to open is retired).
          rubric: run.rubric_version_id ?? null,
        }
      : null;
  });
  readonly finished = computed(() => {
    const run = this.current();
    return !!run && isFinalRun(run.state);
  });
  /** A finished run that has PAR-14 numbers has results case by case. */
  readonly hasNumbers = computed(() => this.finished() && this.current()?.mae_final !== undefined);

  readonly metrics = this.runsApi.metricsResource(() => {
    const courseId = this.courseId();
    return courseId && this.hasNumbers() ? { courseId, runId: this.runId() } : undefined;
  }, QUIET_WIRE);
  /** The Golden Set the run used: case numbers, conversations and the corrections' base. */
  readonly goldenSet = this.goldenSetsApi.detailResource(() => {
    const courseId = this.courseId();
    const versionId = this.current()?.golden_set_version_id;
    return courseId && versionId && this.hasNumbers() ? { courseId, versionId } : undefined;
  });
  /** The rubric the run used, for the anchors shown while reviewing a score. */
  readonly rubric = this.rubricsApi.rubricResource(() => {
    const courseId = this.courseId();
    const versionId = this.current()?.rubric_version_id;
    return courseId && versionId && this.hasNumbers() ? { courseId, versionId } : undefined;
  });

  /**
   * The course's Golden Set versions, to tell whether the run's version is still the latest. A
   * failed read only skips that hint, so it raises no toast.
   */
  readonly goldenSetVersions = this.goldenSetsApi.goldenSetsResource(
    () => (this.facade.canWrite() && this.hasNumbers() ? this.courseId() : undefined),
    QUIET_WIRE,
  );
  /**
   * A later version of the run's Golden Set (a draft or a published one), the newest first. The
   * backend only creates a next version from the latest one, so corrections would end in a 409.
   */
  readonly newerVersion = computed(() => {
    const base = this.goldenSet.value();
    if (!base) {
      return null;
    }
    const newer = (this.goldenSetVersions.value()?.items ?? [])
      .filter(item => item.family_id === base.family_id && item.version > base.version)
      .sort((a, b) => b.version - a.version);
    return newer[0] ?? null;
  });

  readonly canReview = computed(
    () =>
      this.facade.canWrite() &&
      this.hasNumbers() &&
      !!this.current()?.golden_set_version_id &&
      !!this.goldenSet.value() &&
      // A version list that could not be read does not block corrections: the backend still checks.
      (!!this.goldenSetVersions.value() || !!this.goldenSetVersions.error()) &&
      !this.newerVersion(),
  );

  readonly backHref = computed(
    () => `/courses/${this.courseId() ?? ''}/ai-consumption/calibration/history`,
  );

  /** The same place as a route, so the link stays in the app and keeps its query (`?tab=`). */
  readonly backTree = computed(() => this.router.parseUrl(this.backHref()));

  /**
   * How far the run got, from 0 to 100. A final state is not 100 by itself: a run that failed or
   * expired before it was evaluated keeps what the backend reported (0 when it said nothing).
   */
  readonly progressValue = computed(() => {
    const run = this.current();
    if (!run) {
      return 0;
    }
    return run.progress ?? (run.state === 'PASSED' || run.mae_final !== undefined ? 100 : 0);
  });

  readonly metricColumns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const header = (key: string): string => this.i18n.t(`courses.calibration.run.columns.${key}`);
    const columns: GenericTableColumn[] = [
      { key: 'case', header: header('case') },
      { key: 'dimension', header: header('dimension') },
      { key: 'human', header: header('human'), align: 'right' },
      { key: 'model', header: header('model'), align: 'right' },
      { key: 'error', header: header('error'), align: 'right' },
      { key: 'threshold', header: header('threshold'), align: 'right' },
      { key: 'status', header: header('status') },
    ];
    return this.canReview()
      ? [...columns, { key: 'review', header: this.i18n.t('courses.calibration.runDetail.review') }]
      : columns;
  });

  readonly metricRows = computed<GenericTableRow[]>(() => {
    const cases = this.goldenSet.value()?.cases ?? [];
    return (this.metrics.value()?.metrics ?? []).map((metric, index) => {
      const key = (metric.dimension ?? metric.subcriterion_id ?? '').toUpperCase();
      const order = cases.find(item => item.id === metric.case_id)?.order;
      return {
        id: `${metric.case_id}:${key}:${index}`,
        case_id: metric.case_id,
        // The Golden Set orders its cases from 0; the screens number them from 1, like the editor.
        // A case the Golden Set no longer lists has no number: never a piece of its id.
        case:
          order === undefined
            ? this.i18n.t('courses.calibration.runDetail.caseWithoutOrder')
            : order + 1,
        dimension_key: isDimension(key) ? key : null,
        dimension: this.dimensionLabel(key),
        human: metric.human_score,
        model: metric.model_score,
        error: metric.absolute_error,
        threshold: metric.threshold,
        over: metric.absolute_error > metric.threshold,
        status: this.i18n.t(
          metric.absolute_error > metric.threshold
            ? 'courses.calibration.run.aboveThreshold'
            : 'courses.calibration.run.withinThreshold',
        ),
      };
    });
  });

  readonly reviewing = signal<ScoreReviewTarget | null>(null);
  readonly reviewOpen = signal(false);
  readonly pending = signal<readonly PendingCorrection[]>([]);
  readonly publishing = signal(false);
  readonly publishProblem = signal<string | null>(null);

  /** The conversation of the case under review. */
  readonly reviewTranscript = computed(() => {
    const target = this.reviewing();
    return target
      ? (this.goldenSet.value()?.cases.find(item => item.id === target.case_id)?.transcript ?? [])
      : [];
  });
  /** The anchors of the dimension under review. */
  readonly reviewAnchors = computed(() => {
    const target = this.reviewing();
    return target
      ? (this.rubric.value()?.dimensions?.find(item => item.key === target.dimension)?.anchors ??
          null)
      : null;
  });

  /** Where a navigation held back by pending corrections was heading, while the teacher decides. */
  readonly leaveTarget = signal<string | null>(null);
  /** Lets the resumed navigation through the guard once the teacher chose to leave. */
  private leaveConfirmed = false;
  /**
   * Whether the held-back navigation came from the browser's Back or Forward button. The router
   * already put the page's URL in that history entry, so leaving replaces it instead of adding one.
   */
  private leaveByHistory = false;

  /** When the page started following the run, to slow the polling down. */
  private pollingSince = 0;

  constructor() {
    effect(onCleanup => {
      const run = this.current();
      if (!run || isFinalRun(run.state)) {
        this.pollingSince = 0;
        return;
      }
      // A failure that asking again will not fix (a 403 or a 404) stops polling.
      const failure = this.run.error();
      if (this.run.isLoading() || (failure && !mayRetry(failure))) {
        return;
      }
      if (this.pollingSince === 0) {
        this.pollingSince = Date.now();
      }
      const timer = setTimeout(
        () => this.run.reload(),
        nextPollDelay(Date.now() - this.pollingSince),
      );
      onCleanup(() => clearTimeout(timer));
    });
  }

  /** @returns the run's state with text, never color alone */
  stateText(): string {
    const run = this.current();
    if (!run) {
      return '';
    }
    return run.state === 'RUNNING'
      ? this.i18n.t('courses.calibration.run.running', { progress: run.progress ?? 0 })
      : this.i18n.t(`courses.calibration.run.state.${run.state}`);
  }

  stateTone(): Tone {
    const run = this.current();
    return run ? runTone(run.state) : 'neutral';
  }

  maeOk(): boolean {
    const run = this.current();
    return !!run && maeWithinPar14(run);
  }

  errorOk(): boolean {
    const run = this.current();
    return !!run && errorWithinPar14(run);
  }

  failureText(): string {
    const run = this.current();
    return run ? this.i18n.t(runFailureKey(run)) : '';
  }

  /** @param value a PAR-14 number @returns it with up to two decimals in the active language */
  score(value: number | undefined): string {
    return formatScore(value, this.i18n.locale());
  }

  /** @param value an ISO instant @returns it with the configured regional format, or a dash */
  date(value: string | undefined): string {
    return value ? this.regionalFormat.dateTime(value) : '—';
  }

  /** @param row a metrics row @returns whether its score can be reviewed */
  reviewable(row: GenericTableRow): boolean {
    return this.canReview() && !!row['dimension_key'];
  }

  /** Opens the review of one result. */
  review(row: GenericTableRow): void {
    const dimension = row['dimension_key'];
    if (!this.reviewable(row) || !isDimension(dimension)) {
      return;
    }
    const pending = this.pending().find(
      item => item.case_id === row['case_id'] && item.dimension === dimension,
    );
    this.reviewing.set({
      case_id: String(row['case_id']),
      case_number: Number(row['case']) || 0,
      dimension,
      dimension_label: String(row['dimension']),
      human_score: pending?.from ?? Number(row['human']),
      model_score: Number(row['model']),
      pending: pending ? { to: pending.to, reason: pending.reason } : null,
    });
    this.reviewOpen.set(true);
  }

  /**
   * Adds a correction; a new one for the same case and dimension replaces the previous one, and one
   * that sets the original score back drops it.
   */
  addCorrection(correction: ScoreCorrection): void {
    const target = this.reviewing();
    if (!target) {
      return;
    }
    const item: PendingCorrection = {
      ...correction,
      case_number: target.case_number,
      dimension_label: target.dimension_label,
    };
    this.pending.update(current => [
      ...current.filter(
        other => !(other.case_id === item.case_id && other.dimension === item.dimension),
      ),
      ...(item.to === item.from ? [] : [item]),
    ]);
    this.publishProblem.set(null);
    this.reviewing.set(null);
  }

  removeCorrection(correction: PendingCorrection): void {
    this.pending.update(current => current.filter(other => other !== correction));
  }

  /** The discard drops the reasons the teacher wrote, so it waits for a confirmation. */
  readonly discardConfirmOpen = signal(false);

  /** Drops every pending correction, for when the Golden Set already moved on. */
  discardPending(): void {
    this.pending.set([]);
    this.publishProblem.set(null);
  }

  /** @param item a pending correction @returns a stable key for the list */
  correctionKey(item: Pick<ScoreCorrection, 'case_id' | 'dimension'>): string {
    return `${item.case_id}:${item.dimension}`;
  }

  /**
   * Publishes the next version of the Golden Set and calibrates again with it: same rubric, same
   * model, the corrected cases. The teacher lands on the launch page following the new run.
   */
  publish(): void {
    const courseId = this.courseId();
    const run = this.current();
    const versionId = run?.golden_set_version_id;
    if (
      !courseId ||
      !versionId ||
      this.pending().length === 0 ||
      this.publishing() ||
      !this.modelsReady() ||
      this.newerVersion()
    ) {
      return;
    }
    this.publishing.set(true);
    this.publishProblem.set(null);
    this.corrections
      .publishCorrections(courseId, versionId, this.pending())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: version => {
          this.pending.set([]);
          this.relaunch(courseId, run?.rubric_version_id, version, run?.model_deployment_id);
        },
        error: (failure: unknown) => {
          this.publishing.set(false);
          this.publishProblem.set(this.publishFailureText(failure));
          // The versions may have changed: a draft left, a version maybe published, a 409
          // because another tab created a draft, or a 404 for a version that is gone. Reading
          // them again shows it.
          const status = failureAnswer(failure)?.status;
          if (
            failure instanceof CorrectionDraftLeftError ||
            failure instanceof PublishUnconfirmedError ||
            status === 409 ||
            status === 404
          ) {
            this.goldenSetVersions.reload();
          }
        },
      });
  }

  /**
   * Starts the calibration with the corrected Golden Set, the rubric and the model of this run,
   * then follows the new run on the launch page. The corrections are already published: a failed
   * start says so and leaves the teacher on the launch page to start it from there.
   */
  private relaunch(
    courseId: string,
    rubricVersionId: string | undefined,
    version: GoldenSetVersion,
    deploymentId: string | undefined,
  ): void {
    const launch = ['/courses', courseId, 'ai-consumption', 'calibration', 'launch'];
    const model = relaunchModelOf(
      deploymentId,
      this.models.value()?.items ?? [],
      !!this.models.error(),
    );
    if (!rubricVersionId || !('id' in model)) {
      // Never another model in its place: the corrections are published, the rest is up to them.
      this.publishing.set(false);
      if (rubricVersionId && 'refusal' in model) {
        this.toast.warning(
          `${this.i18n.t('calibrationFlow.scores.relaunchFailed', { version: version.version })} ${this.i18n.t(`calibrationFlow.history.relaunch${model.refusal}`)}`,
        );
      } else {
        this.toast.success(
          this.i18n.t('calibrationFlow.scores.published', { version: version.version }),
        );
      }
      void this.router.navigate(launch);
      return;
    }
    this.runsApi
      .start(courseId, rubricVersionId, version.id, crypto.randomUUID(), model.id)
      .pipe(
        finalize(() => this.publishing.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: started => {
          this.toast.success(
            this.i18n.t('calibrationFlow.scores.relaunched', { version: version.version }),
          );
          void this.router.navigate(launch, { queryParams: { run: started.id } });
        },
        error: () => {
          this.toast.warning(
            this.i18n.t('calibrationFlow.scores.relaunchFailed', { version: version.version }),
          );
          void this.router.navigate(launch);
        },
      });
  }

  /**
   * Asked by the route guard before any navigation leaves the page: with corrections not yet
   * published it holds the navigation back and asks.
   *
   * @param targetUrl the URL the router was heading to
   * @param byHistory whether the browser's Back or Forward button started the navigation
   */
  canLeave(targetUrl: string, byHistory = false): boolean {
    if (this.leaveConfirmed || this.pending().length === 0) {
      return true;
    }
    this.leaveTarget.set(targetUrl);
    this.leaveByHistory = byHistory;
    return false;
  }

  stay(): void {
    this.leaveTarget.set(null);
  }

  /** Drops the pending corrections by resuming the navigation the guard held back. */
  leave(): void {
    const url = this.leaveTarget();
    this.leaveTarget.set(null);
    if (!url) {
      return;
    }
    this.leaveConfirmed = true;
    void this.router.navigateByUrl(url, { replaceUrl: this.leaveByHistory }).finally(() => {
      this.leaveConfirmed = false;
    });
  }

  /** Closing or reloading the tab with corrections not yet published asks the browser first. */
  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.pending().length > 0) {
      event.preventDefault();
    }
  }

  /** @param failure why publishing failed @returns what the teacher can do about it */
  private publishFailureText(failure: unknown): string {
    if (failure instanceof CorrectionDraftLeftError) {
      return this.i18n.t('courses.calibration.runDetail.publishDraftLeft', {
        version: failure.draft.version,
      });
    }
    if (failure instanceof PublishUnconfirmedError) {
      return this.i18n.t('courses.calibration.runDetail.publishUnconfirmed', {
        version: failure.draft.version,
      });
    }
    // A 409: the Golden Set already has a draft or a newer version than the one the run used.
    // A 404: the version is gone, or it is not of this organization (llm-service answers alike).
    const status = failureAnswer(failure)?.status;
    if (status === 404) {
      return this.i18n.t('courses.calibration.runDetail.publishGone');
    }
    return this.i18n.t(
      status === 409
        ? 'courses.calibration.runDetail.publishConflict'
        : 'courses.calibration.runDetail.publishFailed',
    );
  }

  /** @param key a dimension key @returns its translated name, or the key itself */
  private dimensionLabel(key: string): string {
    if (!key) {
      return '—';
    }
    return isDimension(key)
      ? this.i18n.t(`courses.calibration.rubricEditor.dimensions.${key}`)
      : key;
  }
}
