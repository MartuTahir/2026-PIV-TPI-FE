import { formatDate } from '@angular/common';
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

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericEmptyState,
  GenericModal,
  GenericProgress,
  GenericSkeleton,
  GenericStep,
  GenericStepper,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  Tone,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import {
  errorWithinPar14,
  failureAnswer,
  formatScore,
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
import {
  ChallengeCalibrationService,
  CourseCalibrationRunsService,
  CourseGoldenSetsService,
  CourseRubricsService,
  mayRetry,
} from '../../data-access/course-calibration-api';
import {
  CorrectionDraftLeftError,
  GoldenSetCorrectionService,
  PublishUnconfirmedError,
} from '../../data-access/golden-set-correction';
import { CorrectionsLeaveConfirmable } from '../../data-access/pending-corrections.guard';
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
 * Detail of one calibration run (`/courses/:cohortId/settings/calibration/runs/:runId`).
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
    GenericModal,
    GenericProgress,
    GenericSkeleton,
    GenericStepper,
    GenericTable,
    GenericTableCell,
    OverlayFocusDirective,
    RouterLink,
    ScoreReviewModalComponent,
    TPipe,
  ],
  templateUrl: './calibration-run-page.component.html',
  styleUrl: './calibration-run-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:beforeunload)': 'onBeforeUnload($event)' },
})
export class CalibrationRunPageComponent implements CorrectionsLeaveConfirmable {
  private readonly facade = inject(CohortContextFacade);
  private readonly runsApi = inject(CourseCalibrationRunsService);
  private readonly challengeApi = inject(ChallengeCalibrationService);
  private readonly goldenSetsApi = inject(CourseGoldenSetsService);
  private readonly rubricsApi = inject(CourseRubricsService);
  private readonly corrections = inject(GoldenSetCorrectionService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  /** Route param. */
  readonly runId = input.required<string>();

  readonly maxMae = MAX_FINAL_MAE;
  readonly maxError = MAX_INDIVIDUAL_ERROR;
  readonly courseId = computed(() => this.facade.cohort()?.id);
  readonly run = this.challengeApi.runResource(() => {
    const courseId = this.courseId();
    return courseId ? { courseId, runId: this.runId() } : undefined;
  });

  readonly current = computed(() => this.run.value());
  /**
   * A finished run cannot be edited nor cancelled: changing it means calibrating again. The
   * wizard opens with this run's versions selected, for the teacher to change one of them.
   */
  readonly recalibrateParams = computed(() => {
    const run = this.current();
    return run && isFinalRun(run.state) && this.facade.canWrite()
      ? {
          rubricVersionId: run.rubric_version_id ?? null,
          goldenSetVersionId: run.golden_set_version_id ?? null,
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
  });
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

  /** The course's Golden Set versions, to tell whether the run's version is still the latest. */
  readonly goldenSetVersions = this.goldenSetsApi.goldenSetsResource(() =>
    this.facade.canWrite() && this.hasNumbers() ? this.courseId() : undefined,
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
    () => `/courses/${this.courseId() ?? ''}/settings/calibration/history`,
  );

  /** The same place as a route, so the link stays in the app and keeps its query (`?tab=`). */
  readonly backTree = computed(() => this.router.parseUrl(this.backHref()));

  readonly steps = computed<GenericStep[]>(() => {
    this.i18n.lang();
    const state = this.current()?.state;
    const last =
      state && isFinalRun(state)
        ? this.i18n.t(`courses.calibration.run.state.${state}`)
        : this.i18n.t('courses.calibration.runDetail.steps.finished');
    return [
      { id: 'queued', label: this.i18n.t('courses.calibration.run.state.QUEUED') },
      { id: 'running', label: this.i18n.t('courses.calibration.run.state.RUNNING') },
      { id: 'finished', label: last },
    ];
  });
  readonly stepIndex = computed(() => {
    const state = this.current()?.state;
    if (!state || state === 'QUEUED') {
      return 0;
    }
    return state === 'RUNNING' ? 1 : 2;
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
        case: order === undefined ? metric.case_id.slice(0, 8) : order + 1,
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

  /** @param value an ISO date @returns it in the active language, or a dash */
  date(value: string | undefined): string {
    return value ? formatDate(value, 'short', this.i18n.locale()) : '—';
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

  /** Drops every pending correction, for when the Golden Set already moved on. */
  discardPending(): void {
    this.pending.set([]);
    this.publishProblem.set(null);
  }

  /** @param item a pending correction @returns a stable key for the list */
  correctionKey(item: Pick<ScoreCorrection, 'case_id' | 'dimension'>): string {
    return `${item.case_id}:${item.dimension}`;
  }

  /** Publishes the next version of the Golden Set and goes back to calibrate with it. */
  publish(): void {
    const courseId = this.courseId();
    const versionId = this.current()?.golden_set_version_id;
    if (
      !courseId ||
      !versionId ||
      this.pending().length === 0 ||
      this.publishing() ||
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
          this.publishing.set(false);
          this.pending.set([]);
          this.toast.success(
            this.i18n.t('courses.calibration.runDetail.published', { version: version.version }),
          );
          void this.router.navigate(['/courses', courseId, 'settings', 'calibration'], {
            queryParams: { tab: 'calibration' },
          });
        },
        error: (failure: unknown) => {
          this.publishing.set(false);
          this.publishProblem.set(this.publishFailureText(failure));
          // The versions may have changed: a draft left, a version maybe published, or a 409
          // because another tab created a draft. Reading them again shows it.
          if (
            failure instanceof CorrectionDraftLeftError ||
            failure instanceof PublishUnconfirmedError ||
            failureAnswer(failure)?.status === 409
          ) {
            this.goldenSetVersions.reload();
          }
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
    return this.i18n.t(
      failureAnswer(failure)?.status === 409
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
