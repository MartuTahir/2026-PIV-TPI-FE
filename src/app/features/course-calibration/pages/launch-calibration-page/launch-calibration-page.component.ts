import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize, interval } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericIcon,
  GenericPagination,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../core/format';
import { userErrorMessage } from '../../../../core/http/user-error-message';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { PageComponent } from '../../../../core/layout/page/page.component';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ToastService } from '../../../../core/services/toast.service';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { CourseAiSectionNavComponent } from '../../../courses/ui/course-ai-section-nav/course-ai-section-nav.component';
import { AUTHORING_SERVER_SUPPORT } from '../../data-access/authoring-server-support';
import {
  casesForRubric,
  differenceByCriterion,
  RUN_STATUS_TONE,
  RunStatus,
  runStatus,
  StatusTone,
} from '../../data-access/calibration-history-view';
import {
  ActivationPreview,
  CalibrationErrorCode,
  calibrationErrorCode,
  HistoryRun,
  isFinalRun,
  RunMetric,
  StabilityGroup,
} from '../../data-access/calibration.models';
import { CourseRubricPacksService } from '../../data-access/catalogs-api';
import {
  ChallengeCalibrationService,
  CourseCalibrationRunsService,
  CourseGoldenSetsService,
  IdempotencyKeys,
  QUIET_WIRE,
} from '../../data-access/course-calibration-api';
import { CALIBRATION_HELP } from '../../help-topics';
import {
  ActivationModalComponent,
  ActivationPhase,
} from '../../ui/activation-modal/activation-modal.component';
import {
  CasesAuthor,
  NewCasesModalComponent,
} from '../../ui/new-cases-modal/new-cases-modal.component';
import {
  RunDetail,
  RunDetailDrawerComponent,
} from '../../ui/run-detail-drawer/run-detail-drawer.component';

/** Codes of a rejected activation the teacher can act on; the first two ask a new preview. */
const ACTIVATION_ERRORS: Partial<Record<CalibrationErrorCode, string>> = {
  CALIBRATION_PREVIEW_INVALID: 'courses.calibration.errors.previewInvalid',
  CALIBRATION_ACTIVATION_CONFLICT: 'courses.calibration.errors.activationConflict',
  CALIBRATION_RUN_NOT_PASSED: 'courses.calibration.errors.runNotPassed',
  CALIBRATION_RECALIBRATION_REQUIRED: 'courses.calibration.errors.recalibrationRequired',
};
const RETRY_WITH_NEW_PREVIEW: readonly CalibrationErrorCode[] = [
  'CALIBRATION_PREVIEW_INVALID',
  'CALIBRATION_ACTIVATION_CONFLICT',
];

/** @returns the run that stands for a start: a passed one, else the first */
function leadRun(group: StabilityGroup): HistoryRun | null {
  return group.runs.find(run => run.state === 'PASSED') ?? group.runs[0] ?? null;
}

/** @returns the average difference of a start, or null until every one of its runs has one */
function averageDifference(group: StabilityGroup): number | null {
  const values = group.runs.map(run => run.mae_final);
  if (!values.length || !values.every(value => typeof value === 'number')) return null;
  const sum = values.reduce((total, value) => total + value, 0);
  return Math.round((sum / values.length) * 10) / 10;
}

/** @returns how far the 3 runs of a start went, on average */
function averageProgress(group: StabilityGroup): number | null {
  if (!group.runs.length) return null;
  const done = group.runs.map(run => (isFinalRun(run.state) ? 100 : (run.progress ?? 0)));
  return Math.round(done.reduce((sum, value) => sum + value, 0) / done.length);
}

/** Rows of the history per page: the teachers dislike scrolling. */
const PAGE_SIZES = [5, 10, 20];
/** While a run is going, the history asks again this often. */
const REFRESH_MS = 10_000;
/** How many refreshes a just launched run may take to show up in the history. */
const MAX_PENDING_POLLS = 6;

/**
 * "Lanzar calibración": pick a published rubric and the test cases prepared for it and measure the
 * evaluator again. Below, the history of the course, 5 per page, with each run's detail in a
 * drawer.
 */
@Component({
  selector: 'app-launch-calibration-page',
  imports: [
    ActivationModalComponent,
    CourseAiSectionNavComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericIcon,
    GenericPagination,
    GenericSelect,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    HelpHintComponent,
    NewCasesModalComponent,
    PageComponent,
    RunDetailDrawerComponent,
    TPipe,
  ],
  templateUrl: './launch-calibration-page.component.html',
  styleUrl: './launch-calibration-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LaunchCalibrationPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly permissions = inject(PermissionsService);
  private readonly runs = inject(CourseCalibrationRunsService);
  private readonly i18n = inject(I18nPort);
  private readonly regionalFormat = inject(RegionalFormatService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly keys = new IdempotencyKeys();
  private readonly query = toSignal(this.route.queryParamMap, { requireSync: true });

  protected readonly help = CALIBRATION_HELP;
  protected readonly pageSizes = PAGE_SIZES;
<<<<<<< HEAD
  protected readonly pageSize = signal(PAGE_SIZES[0]);
=======
  readonly pageSize = signal(PAGE_SIZES[0]);
>>>>>>> origin/develop
  protected readonly newCasesAvailable = AUTHORING_SERVER_SUPPORT.newCases;
  readonly courseId = computed(() => this.facade.cohort()?.id);
  readonly canLaunch = computed(
    () => this.facade.canWrite() && this.permissions.can('startCourseCalibration'),
  );

  private readonly packs = inject(CourseRubricPacksService).packsResource(this.courseId);
  private readonly sets = inject(CourseGoldenSetsService).goldenSetsResource(this.courseId);
  private readonly active = this.runs.activeResource(this.courseId, QUIET_WIRE);

  /** Every start runs 3 times: the history shows one row per start, with its 3 runs inside. */
  readonly groups = this.runs.groupsResource(this.courseId, QUIET_WIRE);

  // ---- Choosing ---------------------------------------------------------------------------

  private readonly activeCalibrationId = computed(
    () => this.active.value()?.calibration_run_id ?? null,
  );

  readonly published = computed(() =>
    (this.packs.value()?.items ?? []).filter(item => item.state === 'PUBLISHED'),
  );

  readonly rubricId = linkedSignal(() => {
    const wanted = this.query().get('rubric');
    const list = this.published();
    return list.find(item => item.id === wanted)?.id ?? list[0]?.id ?? '';
  });

  readonly cases = computed(() => casesForRubric(this.sets.value()?.items ?? [], this.rubricId()));
  readonly casesId = linkedSignal(() => this.cases()[0]?.id ?? '');

  readonly rubricOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    const activeRubric = this.activeRubricId();
    return this.published().map(item => ({
      value: item.id,
      label: this.i18n.t('calibrationFlow.start.rubricOption', {
        name: item.name,
        version: item.version,
        state: this.i18n.t(
          item.id === activeRubric
            ? 'calibrationFlow.state.active'
            : 'calibrationFlow.state.inactive',
        ),
      }),
    }));
  });

  readonly caseOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return this.cases().map(item => ({
      value: item.id,
      label: this.i18n.t('calibrationFlow.launch.caseOption', {
        name: item.name,
        version: item.version,
        n: item.cases?.length ?? 0,
      }),
    }));
  });

  readonly launching = signal(false);
  readonly launchError = signal('');
  readonly newCasesOpen = signal(false);
  readonly rubricName = computed(() => {
    const pack = this.published().find(item => item.id === this.rubricId());
    return pack ? `${pack.name} · v${pack.version}` : '';
  });

  launch(rubricId = this.rubricId(), casesId = this.casesId()): void {
    const courseId = this.courseId();
    if (!courseId || !rubricId || !casesId || this.launching()) return;
    this.launching.set(true);
    this.launchError.set('');
    this.keys
      .send(`${rubricId}|${casesId}`, key => this.runs.start(courseId, rubricId, casesId, key))
      .pipe(finalize(() => this.launching.set(false)))
      .subscribe({
        next: run => {
          this.toast.success(this.i18n.t('calibrationFlow.confirm.started'));
          this.page.set(0);
          this.groups.reload();
          this.waitForRun(run.id);
        },
        error: (failure: unknown) => {
          const code = calibrationErrorCode(failure);
          this.launchError.set(
            this.i18n.t(
              code
                ? `calibrationFlow.launch.errors.${code}`
                : 'calibrationFlow.launch.errors.generic',
            ),
          );
        },
      });
  }

  /** P3: the new test cases of the chosen rubric are written (or asked for) in their own screen. */
  writeCases(count: number, who: CasesAuthor): void {
    void this.router.navigate(['..', 'cases'], {
      relativeTo: this.route,
      queryParams: { rubric: this.rubricId(), count, who },
    });
  }

  // ---- History ---------------------------------------------------------------------------

  private readonly activeRun = inject(ChallengeCalibrationService).runResource(() => {
    const courseId = this.courseId();
    const runId = this.activeCalibrationId();
    return courseId && runId ? { courseId, runId } : undefined;
  }, QUIET_WIRE);
  private readonly activeRubricId = computed(
    () => this.activeRun.value()?.rubric_version_id ?? null,
  );

  /** The last starts read, kept while a refresh fails so the history and its polling go on. */
  private readonly knownGroups = linkedSignal<
    { courseId: string | undefined; items: StabilityGroup[] | undefined },
    StabilityGroup[]
  >({
    source: () => ({ courseId: this.courseId(), items: this.groups.value()?.items }),
    computation: ({ courseId, items }, previous) =>
      items ?? (previous && previous.source.courseId === courseId ? previous.value : []),
  });
  /** The starts of the course, newest first. */
  private readonly allGroups = computed(() =>
    [...this.knownGroups()].sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? '')),
  );
  readonly total = computed(() => this.allGroups().length);
<<<<<<< HEAD
  /** Zero-based, and pulled back to the last page when the history shrinks under it. */
  readonly page = linkedSignal<number, number>({
    source: () => Math.max(0, Math.ceil(this.total() / this.pageSize()) - 1),
    computation: (lastPage, previous) => Math.min(previous?.value ?? 0, lastPage),
=======
  /** Zero-based, pulled back to the last page when the history shrinks, and reset when the page size changes. */
  readonly page = linkedSignal<{ lastPage: number; size: number }, number>({
    source: () => ({
      lastPage: Math.max(0, Math.ceil(this.total() / this.pageSize()) - 1),
      size: this.pageSize(),
    }),
    computation: (source, previous) =>
      previous && previous.source.size !== source.size
        ? 0
        : Math.min(previous?.value ?? 0, source.lastPage),
>>>>>>> origin/develop
  });
  readonly firstLoad = computed(() => !this.groups.value() && this.groups.isLoading());

  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'date', header: this.i18n.t('calibrationFlow.history.date') },
      { key: 'rubric', header: this.i18n.t('calibrationFlow.history.rubric') },
      { key: 'status', header: this.i18n.t('calibrationFlow.history.state') },
      {
        key: 'difference',
        header: this.i18n.t('calibrationFlow.history.difference'),
        priority: 'secondary',
      },
      { key: 'detail', header: this.i18n.t('calibrationFlow.history.detail'), align: 'right' },
    ];
  });

  readonly rows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    const page = this.allGroups().slice(
      this.page() * this.pageSize(),
      (this.page() + 1) * this.pageSize(),
    );
    return page.map(group => {
      const lead = leadRun(group);
      const difference = averageDifference(group);
      return {
        // The row opens the start through one of its runs, like `?run=` does.
        id: lead?.id ?? group.id,
        date: this.date(group.created_at ?? lead?.created_at),
        rubric: lead ? this.rubricLabel(lead) : '—',
        status: this.groupStatus(group),
        difference: difference === null ? '—' : this.points(difference),
        detail: '',
      };
    });
  });

  /** @returns the badge tone of a status of the table */
  protected statusTone(status: unknown): StatusTone {
    return RUN_STATUS_TONE[status as RunStatus] ?? 'neutral';
  }

  /** A start reads as one: running until its 3 runs end, passed only if the 3 agree. */
  private groupStatus(group: StabilityGroup): RunStatus {
    const activeId = this.activeCalibrationId();
    if (group.runs.some(run => run.id === activeId)) return 'active';
    if (group.state === 'STABLE_PASSED') return 'passed';
    if (group.state === 'RUNNING') return 'running';
    const statuses = group.runs.map(run => runStatus(run, null));
    if (statuses.includes('serverFailed')) return 'serverFailed';
    if (statuses.length > 0 && statuses.every(status => status === 'cancelled')) return 'cancelled';
    return 'notPassed';
  }

  // ---- Detail ----------------------------------------------------------------------------

  readonly detailOpen = signal(false);
  readonly selectedId = signal<string | null>(null);
  /** The start the selected run belongs to. */
  private readonly selectedGroup = computed(() => {
    const id = this.selectedId();
    return this.allGroups().find(group => group.runs.some(run => run.id === id)) ?? null;
  });
  /** A run just launched: the history may not list it yet, so it is not "missing". */
  private readonly pendingRunId = signal<string | null>(null);
  /** Refreshes of the history spent waiting for `pendingRunId`. */
  private pendingPolls = 0;
  /** The run of `?run=` does not exist (any more) in this course. */
  readonly runNotFound = computed(
    () =>
      !!this.selectedId() &&
      this.selectedId() !== this.pendingRunId() &&
      !!this.groups.value() &&
      !this.groups.error() &&
      !this.groups.isLoading() &&
      !this.selectedGroup(),
  );
  private openedFromQuery: string | null = null;

  /** The per-case numbers of each finished run of the open start, by run id. */
  private readonly runMetrics = signal<ReadonlyMap<string, RunMetric[]>>(new Map());
  /** Runs whose numbers are on their way, so a refresh of the history does not ask twice. */
  private readonly metricsInFlight = new Set<string>();
  /** Runs whose numbers could not be read: they are asked again only when the teacher says so. */
  private readonly metricsFailed = signal<ReadonlySet<string>>(new Set());
  /** Whether the numbers of the open start are missing because a request failed. */
  readonly metricsError = computed(() => {
    const failed = this.metricsFailed();
    return !!this.selectedGroup()?.runs.some(run => failed.has(run.id));
  });
  private readonly destroyRef = inject(DestroyRef);

  readonly detail = computed<RunDetail | null>(() => {
    this.i18n.lang();
    const group = this.selectedGroup();
    const lead = group ? leadRun(group) : null;
    if (!group || !lead) return null;
    const pack = this.packs.value()?.items.find(item => item.id === lead.rubric_version_id);
    const labels = new Map((pack?.dimensions ?? []).map(item => [item.key, item.label]));
    const named = (
      metrics: RunMetric[],
    ): (ReturnType<typeof differenceByCriterion>[number] & { name: string })[] =>
      differenceByCriterion(metrics).map(item => ({
        ...item,
        name: labels.get(item.key) ?? item.key,
      }));
    const set = this.sets.value()?.items.find(item => item.id === lead.golden_set_version_id);
    // "Caso 2" is the second case of the golden set, as the teacher wrote them.
    const caseOrder = [...(set?.cases ?? [])]
      .sort((a, b) => a.order - b.order)
      .map(item => item.id);
    return {
      id: lead.id,
      status: this.groupStatus(group),
      rubric: this.rubricLabel(lead),
      date: this.date(group.created_at ?? lead.created_at),
      difference: averageDifference(group),
      progress: averageProgress(group),
      caseCount: set?.cases?.length ?? null,
      criteria: (pack?.dimensions ?? []).map(item => item.label),
      runs: group.runs.map(run => {
        const metrics = this.runMetrics().get(run.id) ?? [];
        return {
          id: run.id,
          status: runStatus(run, null),
          difference: run.mae_final ?? null,
          maxError: run.max_individual_error ?? null,
          byCriterion: named(metrics),
          rows: metrics.map(metric => {
            const key = metric.dimension ?? metric.subcriterion_id ?? '';
            return {
              key: `${metric.case_id}|${key}`,
              caseLabel: this.i18n.t('calibrationFlow.cases.caseNumber', {
                n: caseOrder.indexOf(metric.case_id) + 1 || '?',
              }),
              criterion: labels.get(key) ?? key,
              teacher: metric.human_score,
              evaluator: metric.model_score,
              error: metric.absolute_error,
              over: metric.absolute_error > metric.threshold,
            };
          }),
        };
      }),
    };
  });

  constructor() {
    // `?run=` opens the start of that run once, wherever it is in the history.
    effect(() => {
      const wanted = this.query().get('run');
      if (wanted && wanted !== this.openedFromQuery) {
        this.openedFromQuery = wanted;
        untracked(() => this.openRun(wanted));
      }
    });
    effect(() => {
      if (this.runNotFound()) untracked(() => this.detailOpen.set(false));
    });
    // The history lists the launched run: its drawer opens and it is an ordinary run from here on.
    effect(() => {
      if (this.pendingRunId() && this.selectedGroup()) {
        untracked(() => {
          this.pendingRunId.set(null);
          this.detailOpen.set(true);
        });
      }
    });
    // The numbers of each run of the open start, once it ends.
    effect(() => {
      const courseId = this.courseId();
      const group = this.selectedGroup();
      if (!courseId || !group) return;
      const known = untracked(this.runMetrics);
      const failed = this.metricsFailed();
      for (const run of group.runs) {
        if (
          !isFinalRun(run.state) ||
          known.has(run.id) ||
          failed.has(run.id) ||
          this.metricsInFlight.has(run.id)
        ) {
          continue;
        }
        this.metricsInFlight.add(run.id);
        this.runs
          .metrics(courseId, run.id)
          .pipe(
            takeUntilDestroyed(this.destroyRef),
            finalize(() => this.metricsInFlight.delete(run.id)),
          )
          .subscribe({
            next: answer =>
              this.runMetrics.update(map => new Map(map).set(run.id, answer.metrics ?? [])),
            error: () => this.metricsFailed.update(set => new Set(set).add(run.id)),
          });
      }
    });
    // A start takes minutes: the history follows it while one is going.
    const refresh = interval(REFRESH_MS).subscribe(() => {
      const running =
        !!this.pendingRunId() || this.allGroups().some(group => group.state === 'RUNNING');
      if (this.pendingRunId() && ++this.pendingPolls > MAX_PENDING_POLLS) {
        // It never showed up: the history keeps its own refresh and the row appears when it does.
        this.pendingRunId.set(null);
      }
      if (running && !this.groups.isLoading()) this.groups.reload();
    });
    this.destroyRef.onDestroy(() => refresh.unsubscribe());
  }

  /** Selects a run that was just launched and opens its drawer once the history lists it. */
  private waitForRun(id: string): void {
    this.pendingPolls = 0;
    this.pendingRunId.set(id);
    this.selectedId.set(id);
  }

  /** Asks again for the numbers of the open start that could not be read. */
  retryMetrics(): void {
    const runs = new Set(this.selectedGroup()?.runs.map(run => run.id));
    this.metricsFailed.update(set => new Set([...set].filter(id => !runs.has(id))));
  }

  openRun(id: string): void {
    this.pendingRunId.set(null);
    this.selectedId.set(id);
    this.detailOpen.set(true);
  }

  // ---- Activation ------------------------------------------------------------------------

  // Only a start whose 3 runs agree (STABLE_PASSED) can become the course's.

  readonly canActivate = computed(
    () =>
      this.canLaunch() &&
      this.detail()?.status === 'passed' &&
      this.selectedGroup()?.state === 'STABLE_PASSED',
  );
  readonly activateNote = computed(() => {
    this.i18n.lang();
    return this.canLaunch() && this.selectedGroup()?.state !== 'STABLE_PASSED'
      ? this.i18n.t('calibrationFlow.history.activateNotStable')
      : '';
  });

  readonly activationOpen = signal(false);
  readonly activationPhase = signal<ActivationPhase>('loading');
  readonly activationPreview = signal<ActivationPreview | null>(null);
  readonly activationChoice = signal<ReadonlySet<string>>(new Set());
  readonly activationMessage = signal('');

  /** Step 1: ask the server which challenges move to this calibration. */
  startActivation(message = '', kept?: ReadonlySet<string>): void {
    const courseId = this.courseId();
    // The run that passed speaks for the start, even when another run of it was opened.
    const runId = this.selected()?.id;
    if (!courseId || !runId) return;
    this.activationOpen.set(true);
    this.activationPhase.set('loading');
    this.activationPreview.set(null);
    this.activationMessage.set(message);
    this.runs.preview(courseId, runId).subscribe({
      next: preview => {
        this.activationPreview.set(preview);
        // Every migrable challenge starts checked, unless the teacher had already chosen.
        this.activationChoice.set(
          new Set(
            kept
              ? preview.migrable_challenge_ids.filter(id => kept.has(id))
              : preview.migrable_challenge_ids,
          ),
        );
        this.activationPhase.set('review');
      },
      error: (failure: unknown) => {
        this.activationPhase.set('review');
        this.activationMessage.set(
          this.activationError(failure, 'courses.calibration.errors.previewFailed'),
        );
      },
    });
  }

  toggleChallenge(change: { id: string; checked: boolean }): void {
    this.activationChoice.update(current => {
      const next = new Set(current);
      if (change.checked) next.add(change.id);
      else next.delete(change.id);
      return next;
    });
  }

  /** Step 2: confirm with the preview's single-use token. */
  confirmActivation(): void {
    const courseId = this.courseId();
    const runId = this.selected()?.id;
    const preview = this.activationPreview();
    if (!courseId || !runId || !preview || this.activationPhase() !== 'review') return;
    const chosen = preview.migrable_challenge_ids.filter(id => this.activationChoice().has(id));
    this.activationPhase.set('confirming');
    this.activationMessage.set('');
    this.runs.activate(courseId, runId, preview.preview_token, chosen).subscribe({
      next: () => {
        this.activationOpen.set(false);
        this.detailOpen.set(false);
        this.toast.success(
          this.i18n.t('courses.calibration.activation.success', { count: chosen.length }),
        );
        this.active.reload();
        this.groups.reload();
      },
      error: (failure: unknown) => {
        const message = this.activationError(
          failure,
          'courses.calibration.errors.activationFailed',
        );
        const code = calibrationErrorCode(failure);
        if (code && RETRY_WITH_NEW_PREVIEW.includes(code)) {
          // The token is used up: the course changed, so ask for the list again.
          this.startActivation(message, this.activationChoice());
          return;
        }
        this.activationPhase.set('review');
        this.activationMessage.set(message);
      },
    });
  }

  private activationError(failure: unknown, fallbackKey: string): string {
    const code = calibrationErrorCode(failure);
    const key = code ? ACTIVATION_ERRORS[code] : undefined;
    return key ? this.i18n.t(key) : userErrorMessage(failure, this.i18n, this.i18n.t(fallbackKey));
  }

  /** The run that stands for the open start. */
  private selected(): HistoryRun | null {
    const group = this.selectedGroup();
    return group ? leadRun(group) : null;
  }

  relaunchSelected(): void {
    const run = this.selected();
    if (run?.rubric_version_id && run.golden_set_version_id) {
      this.launch(run.rubric_version_id, run.golden_set_version_id);
    }
  }

  /** P2: straight to the criteria of the version this run used, as its next version. */
  changeSelected(): void {
    const run = this.selected();
    if (!AUTHORING_SERVER_SUPPORT.nextVersion || !run?.rubric_version_id) return;
    void this.router.navigate(['..', 'create'], {
      relativeTo: this.route,
      queryParams: { mode: 'ai', from: run.rubric_version_id },
    });
  }

  readonly hubLink = computed(() => [
    '/courses',
    this.courseId() ?? '',
    'ai-consumption',
    'calibration',
  ]);

  protected readonly canChange = AUTHORING_SERVER_SUPPORT.nextVersion;

  private rubricLabel(run: Pick<HistoryRun, 'rubric_version_id'>): string {
    const pack = this.packs.value()?.items.find(item => item.id === run?.rubric_version_id);
    return pack
      ? `${pack.name} · v${pack.version}`
      : this.i18n.t('calibrationFlow.history.unknownRubric');
  }

  private date(value: string | undefined): string {
    if (!value) return '—';
    return this.regionalFormat.dateTime(value);
  }

  /** @returns "1 punto" or "2,4 puntos", the singular picked from the rounded value */
  private points(value: number): string {
    const count = this.number(value);
    return this.i18n.t(`calibrationFlow.history.points.${count === '1' ? 'one' : 'many'}`, {
      count,
    });
  }

  private number(value: number): string {
    return new Intl.NumberFormat(this.i18n.locale(), { maximumFractionDigits: 1 }).format(value);
  }
}
