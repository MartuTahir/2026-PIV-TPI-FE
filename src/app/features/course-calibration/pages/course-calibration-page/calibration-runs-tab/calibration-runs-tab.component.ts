import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  Injector,
  input,
  linkedSignal,
  output,
  runInInjectionContext,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCheckbox,
  GenericDisclosure,
  GenericEmptyState,
  GenericProgress,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTablePaginationLabels,
  GenericTableRow,
  Tone,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../../core/format';
import { userErrorMessage } from '../../../../../core/http/user-error-message';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { PermissionsService } from '../../../../../core/services/permissions.service';
import { PAGE_SIZE, PAGE_SIZE_OPTIONS, persistedPageSize } from '../../../../../core/pagination';
import { ToastService } from '../../../../../core/services/toast.service';
import {
  ActivationPreview,
  CalibrationErrorCode,
  calibrationErrorCode,
  CalibrationRun,
  errorWithinPar14,
  formatScore,
  isFinalRun,
  isNotFound,
  maeWithinPar14,
  MAX_FINAL_MAE,
  MAX_INDIVIDUAL_ERROR,
  MIN_CASES,
  nextPollDelay,
  RunMetrics,
  runFailureKey,
  runTone,
  StabilityGroup,
  StabilityState,
  DIMENSIONS,
} from '../../../data-access/calibration.models';
import {
  CalibrationResource,
  CourseCalibrationRunsService,
  CourseGoldenSetsService,
  CourseRubricsService,
  IdempotencyKeys,
  mayRetry,
  QUIET_WIRE,
} from '../../../data-access/course-calibration-api';
import { CalibrationContextPanelComponent } from '../../../ui/calibration-context-panel/calibration-context-panel.component';
import { CalibrationVerificationPanelComponent } from '../../calibration-verification-panel/calibration-verification-panel.component';
import { CalibrationTab } from '../course-calibration-page.component';

/** Where the metrics of one run are: loading, shown, or failed. */
type MetricsStatus = 'loading' | 'ready' | 'error';

/** The inline two-step activation of one stable group. */
interface ActivationState {
  readonly groupId: string;
  readonly runId: string;
  readonly phase: 'loading' | 'review' | 'confirming';
  readonly preview: ActivationPreview | null;
  readonly selected: ReadonlySet<string>;
  /** The teacher's choice on an earlier preview, kept while a new one is asked for. */
  readonly kept?: ReadonlySet<string>;
  readonly message: string | null;
}

/** Codes the start form explains; anything else is a generic failure. */
const START_ERRORS: Partial<Record<CalibrationErrorCode, string>> = {
  CALIBRATION_VERSIONS_NOT_PUBLISHED: 'courses.calibration.errors.versionsNotPublished',
  CALIBRATION_MODEL_NOT_SELECTED: 'courses.calibration.errors.modelNotSelected',
  CALIBRATION_GOLDEN_SET_INCOMPLETE: 'courses.calibration.errors.goldenSetIncomplete',
  PROVIDER_LIMITS_UNAVAILABLE: 'courses.calibration.errors.providerLimitsUnavailable',
};

/** Codes of a rejected activation: the first two ask for a new preview. */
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

/**
 * Calibración tab: the active calibration, whether the course is ready, the start form, every
 * stability group (polled while one runs) with its PAR-14 numbers, and the two-step activation.
 * No cancel button (the backend does not support it) and no model selector (the server picks it).
 */
// ui-review: a tab with a few versions or groups, not a collection screen; the table is enough
@Component({
  selector: 'app-calibration-runs-tab',
  imports: [
    CalibrationContextPanelComponent,
    CalibrationVerificationPanelComponent,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCheckbox,
    GenericDisclosure,
    GenericEmptyState,
    GenericProgress,
    GenericSelect,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    RouterLink,
    TPipe,
  ],
  templateUrl: './calibration-runs-tab.component.html',
  styleUrl: './calibration-runs-tab.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalibrationRunsTabComponent {
  protected readonly pageSize = persistedPageSize(PAGE_SIZE.dense);
  protected readonly pageSizeOptions = PAGE_SIZE_OPTIONS.dense;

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

  private readonly runs = inject(CourseCalibrationRunsService);
  private readonly rubricsApi = inject(CourseRubricsService);
  private readonly goldenSetsApi = inject(CourseGoldenSetsService);
  private readonly i18n = inject(I18nPort);
  private readonly regionalFormat = inject(RegionalFormatService);
  private readonly toast = inject(ToastService);
  private readonly permissions = inject(PermissionsService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  readonly courseId = input.required<string>();
  readonly canWrite = input(false);
  /** A readiness link asks the page to open another tab. */
  readonly goToTab = output<CalibrationTab>();

  readonly maxMae = MAX_FINAL_MAE;
  readonly maxError = MAX_INDIVIDUAL_ERROR;

  // The tab explains every failed read where its data goes, and the groups are polled while one
  // runs: none of these reads is toasted.
  readonly groups = this.runs.groupsResource(() => this.courseId(), QUIET_WIRE);
  readonly active = this.runs.activeResource(() => this.courseId(), QUIET_WIRE);
  readonly rubrics = this.rubricsApi.rubricsResource(() => this.courseId(), QUIET_WIRE);
  readonly goldenSets = this.goldenSetsApi.goldenSetsResource(() => this.courseId(), QUIET_WIRE);

  /** 404 means "no active calibration": it is a state, not an error. */
  readonly activeMissing = computed(() => isNotFound(this.active.error()));
  readonly activeFailed = computed(() => !!this.active.error() && !this.activeMissing());
  /** The active calibration was read (or is known to be missing). */
  readonly activeKnown = computed(() => !!this.active.value() || this.activeMissing());
  readonly activeRunId = computed(() =>
    this.activeMissing() ? null : (this.active.value()?.calibration_run_id ?? null),
  );

  /** Oldest first, whatever order the list came in, so `.at(-1)` is the newest. */
  readonly publishedRubrics = computed(() =>
    (this.rubrics.value()?.items ?? [])
      .filter(rubric => rubric.state === 'PUBLISHED')
      .sort((a, b) => a.version - b.version),
  );
  readonly publishedGoldenSets = computed(() =>
    (this.goldenSets.value()?.items ?? [])
      .filter(set => set.state === 'PUBLISHED' && (set.cases?.length ?? 0) >= MIN_CASES)
      // Versions are numbered per family (a copied base starts again at 1): the creation date
      // decides first, the version only between sets created at the same time.
      .sort(
        (a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? '') || a.version - b.version,
      ),
  );
  readonly rubricReady = computed(() => this.publishedRubrics().length > 0);
  readonly goldenSetReady = computed(() => this.publishedGoldenSets().length > 0);

  readonly rubricOptions = computed<GenericSelectOption[]>(() =>
    this.publishedRubrics().map(rubric => ({
      value: rubric.id,
      label: this.i18n.t('courses.calibration.start.versionOption', {
        name: rubric.name,
        version: rubric.version,
      }),
    })),
  );
  readonly goldenSetOptions = computed<GenericSelectOption[]>(() =>
    this.publishedGoldenSets().map(set => ({
      value: set.id,
      label: this.i18n.t('courses.calibration.start.goldenSetOption', {
        name: set.name,
        version: set.version,
        count: set.cases?.length ?? 0,
      }),
    })),
  );
  /** The newest published version is picked by default; the teacher can change it. */
  readonly rubricId = linkedSignal(() => this.publishedRubrics().at(-1)?.id ?? '');
  readonly goldenSetId = linkedSignal(() => this.publishedGoldenSets().at(-1)?.id ?? '');

  readonly starting = signal(false);
  readonly startError = signal<string | null>(null);
  /** The start failed because the model has no limits loaded: an administrator can fix it. */
  readonly limitsMissing = signal(false);
  readonly canLoadLimits = computed(() => this.permissions.can('manageAiProviders'));

  /**
   * The last groups that loaded: a failed check keeps them on screen, so a running group is still
   * followed and the next poll can recover instead of stopping for good.
   */
  private readonly knownGroups = linkedSignal<
    { courseId: string; items: StabilityGroup[] | undefined },
    StabilityGroup[]
  >({
    source: () => ({ courseId: this.courseId(), items: this.groups.value()?.items }),
    // Only the same course keeps its groups: another course starts empty until it loads.
    computation: ({ courseId, items }, previous) =>
      items ?? (previous?.source.courseId === courseId ? previous.value : []),
  });

  /** Newest group first. */
  readonly sortedGroups = computed<StabilityGroup[]>(() =>
    [...this.knownGroups()].sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? '')),
  );
  readonly anyRunning = computed(() =>
    this.sortedGroups().some(group => group.state === 'RUNNING'),
  );
  readonly latestFailed = computed(() => this.sortedGroups()[0]?.state === 'FAILED');

  /** What the live region says: the newest group's state. */
  readonly announcement = computed(() => {
    const latest = this.sortedGroups()[0];
    return latest ? this.groupStateText(latest.state) : '';
  });

  /** One metrics resource per run, created the first time its disclosure opens. */
  private readonly metricsByRun = signal<Readonly<Record<string, CalibrationResource<RunMetrics>>>>(
    {},
  );
  /** A half-done activation belongs to its course: another course starts without one. */
  readonly activation = linkedSignal<string, ActivationState | null>({
    source: this.courseId,
    computation: () => null,
  });

  readonly metricColumns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const header = (key: string): string => this.i18n.t(`courses.calibration.run.columns.${key}`);
    return [
      { key: 'case', header: header('case') },
      { key: 'dimension', header: header('dimension') },
      { key: 'human', header: header('human'), align: 'right' },
      { key: 'model', header: header('model'), align: 'right' },
      { key: 'error', header: header('error'), align: 'right' },
      { key: 'threshold', header: header('threshold'), align: 'right' },
      { key: 'status', header: header('status') },
    ];
  });

  /** When the page started following a running group, to slow the polling down. */
  private pollingSince = 0;
  /** The start keeps its Idempotency-Key while a retry may repeat it. */
  private readonly startKeys = new IdempotencyKeys();
  /**
   * The groups on screen when a start failed. A group that shows up later is the one that start
   * created (its answer was lost), so its key is done: starting again must make a new group.
   */
  private readonly groupsBeforeFailedStart = signal<ReadonlySet<string> | null>(null);

  constructor() {
    effect(() => {
      const before = this.groupsBeforeFailedStart();
      if (before && this.sortedGroups().some(group => !before.has(group.id))) {
        untracked(() => {
          this.startKeys.settle();
          this.groupsBeforeFailedStart.set(null);
        });
      }
    });
    // Check again while a group runs: every 3 s for a minute, then every 10 s. A reload in
    // progress only waits: the clock keeps counting from when the page started following.
    effect(onCleanup => {
      if (!this.anyRunning()) {
        this.pollingSince = 0;
        return;
      }
      // A failure that asking again will not fix (a 403 or a 404) stops polling: the warning
      // above the list offers to retry by hand.
      const failure = this.groups.error();
      if (this.groups.isLoading() || (failure && !mayRetry(failure))) {
        return;
      }
      if (this.pollingSince === 0) {
        this.pollingSince = Date.now();
      }
      const timer = setTimeout(
        () => this.groups.reload(),
        nextPollDelay(Date.now() - this.pollingSince),
      );
      onCleanup(() => clearTimeout(timer));
    });
  }

  /** @param tab tab a readiness link opens */
  open(tab: CalibrationTab): void {
    this.goToTab.emit(tab);
  }

  start(): void {
    const rubricId = this.rubricId();
    const goldenSetId = this.goldenSetId();
    if (!rubricId || !goldenSetId || this.starting()) {
      return;
    }
    this.starting.set(true);
    this.startError.set(null);
    this.limitsMissing.set(false);
    const courseId = this.courseId();
    const groupsBefore = new Set(this.sortedGroups().map(group => group.id));
    this.startKeys
      .send(`${rubricId}|${goldenSetId}`, key =>
        this.runs.start(courseId, rubricId, goldenSetId, key),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.starting.set(false);
          this.groupsBeforeFailedStart.set(null);
          this.toast.success(
            this.i18n.t('courses.calibration.start.started'),
            this.i18n.t('courses.calibration.start.startedBody'),
          );
          this.groups.reload();
        },
        error: (failure: unknown) => {
          this.starting.set(false);
          this.limitsMissing.set(calibrationErrorCode(failure) === 'PROVIDER_LIMITS_UNAVAILABLE');
          this.startError.set(
            this.rejectionText(failure, START_ERRORS, 'courses.calibration.errors.startFailed'),
          );
          // The group may exist even if the answer was lost: show it, and once it shows up the
          // retry key is done (see groupsBeforeFailedStart).
          this.groupsBeforeFailedStart.set(groupsBefore);
          this.groups.reload();
        },
      });
  }

  /** @param run a run of a group @returns whether it is finished, so its numbers mean something */
  isFinished(run: CalibrationRun): boolean {
    return isFinalRun(run.state);
  }

  /** @param run a run @returns its state with text, never color alone */
  runStateText(run: CalibrationRun): string {
    if (run.state === 'RUNNING') {
      return this.i18n.t('courses.calibration.run.running', { progress: run.progress ?? 0 });
    }
    return this.i18n.t(`courses.calibration.run.state.${run.state}`);
  }

  /** The shared tone of a run state, for the badges next to its text. */
  readonly runTone = runTone;

  /** @param state a group state @returns its text */
  groupStateText(state: StabilityState): string {
    return this.i18n.t(`courses.calibration.groups.state.${state}`);
  }

  /** @param state a group state @returns its badge tone */
  groupTone(state: StabilityState): Tone {
    return state === 'STABLE_PASSED' ? 'success' : state === 'FAILED' ? 'danger' : 'primary';
  }

  /** @param group a group @returns its title with the date it started */
  groupTitle(group: StabilityGroup): string {
    return this.i18n.t('courses.calibration.groups.title', {
      date: group.created_at ? this.date(group.created_at) : '—',
    });
  }

  /** @param run a run @returns whether its final MAE meets PAR-14 */
  maeOk(run: CalibrationRun): boolean {
    return maeWithinPar14(run);
  }

  /** @param run a run @returns whether no case went past the individual threshold */
  errorOk(run: CalibrationRun): boolean {
    return errorWithinPar14(run);
  }

  /** @param run a failed run @returns why it failed, from its stable code when known */
  failureText(run: CalibrationRun): string {
    // Without a code the run finished outside PAR-14: the numbers above say where.
    return this.i18n.t(runFailureKey(run));
  }

  /** @param index position of a run in its group @returns "Corrida 1 de 3" */
  runLabel(index: number, total: number): string {
    return this.i18n.t('courses.calibration.run.label', { n: index + 1, total });
  }

  /** @param group a group @returns whether the teacher can activate it now */
  canActivate(group: StabilityGroup): boolean {
    return (
      this.canWrite() &&
      // Until the active calibration is known, the active group could be offered for activation.
      this.activeKnown() &&
      group.state === 'STABLE_PASSED' &&
      !group.runs.some(run => run.id === this.activeRunId())
    );
  }

  /** @param group a group @returns whether it is the course's active calibration */
  isActive(group: StabilityGroup): boolean {
    return group.runs.some(run => run.id === this.activeRunId());
  }

  /**
   * Loads the per-case numbers the first time a run's disclosure opens.
   *
   * @param run the run
   * @param open whether the disclosure is open now
   */
  toggleMetrics(run: CalibrationRun, open: boolean): void {
    if (!open) {
      return;
    }
    const current = this.metricsByRun()[run.id];
    if (current) {
      // Opening again after a failure asks once more.
      if (this.metricsStatus(run.id) === 'error') {
        current.reload();
      }
      return;
    }
    const ids = { courseId: this.courseId(), runId: run.id };
    const metrics = runInInjectionContext(this.injector, () =>
      this.runs.metricsResource(() => ids, QUIET_WIRE),
    );
    this.metricsByRun.update(byRun => ({ ...byRun, [run.id]: metrics }));
  }

  /** @param runId a run @returns where its metrics are, or undefined before it opens */
  metricsStatus(runId: string): MetricsStatus | undefined {
    const metrics = this.metricsByRun()[runId];
    if (!metrics) {
      return undefined;
    }
    if (metrics.value()) {
      return 'ready';
    }
    return metrics.error() ? 'error' : 'loading';
  }

  /** @param runId a run @returns the rows of its metrics table */
  metricRows(runId: string): GenericTableRow[] {
    const metrics = this.metricsByRun()[runId]?.value()?.metrics ?? [];
    // A case has one row per dimension: it keeps the number of its first row, never a piece of its id.
    const caseNumbers = new Map<string, number>();
    const caseNumber = (caseId: string): number => {
      let number = caseNumbers.get(caseId);
      if (number === undefined) {
        number = caseNumbers.size + 1;
        caseNumbers.set(caseId, number);
      }
      return number;
    };
    return metrics.map(metric => ({
      case: caseNumber(metric.case_id),
      dimension: this.dimensionLabel(metric.dimension ?? metric.subcriterion_id ?? null),
      human: metric.human_score,
      model: metric.model_score,
      error: metric.absolute_error,
      threshold: metric.threshold,
      status: this.i18n.t(
        metric.absolute_error > metric.threshold
          ? 'courses.calibration.run.aboveThreshold'
          : 'courses.calibration.run.withinThreshold',
      ),
      over: metric.absolute_error > metric.threshold,
    }));
  }

  /** Step 1: ask which challenges migrate. */
  startActivation(group: StabilityGroup): void {
    const run = group.runs.find(item => item.state === 'PASSED') ?? group.runs[0];
    if (!run) {
      return;
    }
    // Retrying a preview that failed keeps the choice the teacher made before it.
    const current = this.activation();
    this.requestPreview(
      group.id,
      run.id,
      null,
      current?.groupId === group.id ? current.kept : undefined,
    );
  }

  /** @param challengeId a migrable challenge @param checked whether it migrates */
  toggleChallenge(challengeId: string, checked: boolean): void {
    this.activation.update(state => {
      if (!state) {
        return state;
      }
      const selected = new Set(state.selected);
      if (checked) {
        selected.add(challengeId);
      } else {
        selected.delete(challengeId);
      }
      return { ...state, selected };
    });
  }

  cancelActivation(): void {
    this.activation.set(null);
  }

  /** Step 2: confirm with the preview's token, once. */
  confirmActivation(): void {
    const state = this.activation();
    if (!state?.preview || state.phase !== 'review') {
      return;
    }
    const chosen = state.preview.migrable_challenge_ids.filter(id => state.selected.has(id));
    this.activation.set({ ...state, phase: 'confirming', message: null });
    this.runs
      .activate(this.courseId(), state.runId, state.preview.preview_token, chosen)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.activation.set(null);
          this.toast.success(
            this.i18n.t('courses.calibration.activation.success', { count: chosen.length }),
          );
          this.active.reload();
          this.groups.reload();
        },
        error: (failure: unknown) => {
          const code = calibrationErrorCode(failure);
          const message = this.rejectionText(
            failure,
            ACTIVATION_ERRORS,
            'courses.calibration.errors.activationFailed',
          );
          if (code && RETRY_WITH_NEW_PREVIEW.includes(code)) {
            // The token is single use: the state changed, so ask for a new list.
            this.requestPreview(state.groupId, state.runId, message, state.selected);
            return;
          }
          this.activation.set({ ...state, phase: 'review', message });
          if (code) {
            this.groups.reload();
            this.active.reload();
          }
        },
      });
  }

  /** @param value a PAR-14 number @returns it with up to two decimals in the active language */
  score(value: number | undefined): string {
    return formatScore(value, this.i18n.locale());
  }

  /** @param key a dimension key (or subcriterion id) @returns its translated name */
  dimensionLabel(key: string | null): string {
    if (!key) {
      return '—';
    }
    const upper = key.toUpperCase();
    return (DIMENSIONS as readonly string[]).includes(upper)
      ? this.i18n.t(`courses.calibration.rubricEditor.dimensions.${upper}`)
      : key;
  }

  /**
   * @param position place of the challenge in its list, from 1
   * @returns a readable reference to it; never a piece of its id
   */
  challengeLabel(position: number): string {
    // TODO(G-CHALLENGE): the preview only returns ids; show the title once the backend sends it.
    return this.i18n.t('courses.calibration.activation.challenge', { position });
  }

  retryAll(): void {
    this.groups.reload();
    this.active.reload();
    this.retryReadiness();
  }

  /** Reads again the versions the readiness checklist depends on. */
  retryReadiness(): void {
    this.rubrics.reload();
    this.goldenSets.reload();
  }

  /** @param iso instant @returns the instant with the configured regional format */
  date(iso: string): string {
    return this.regionalFormat.dateTime(iso);
  }

  /**
   * The text of a rejected request: the calibration code this action explains, else the shared
   * text of the backend code or agreed type, else what failed. Never the backend `detail`.
   *
   * @param failure the failed request
   * @param codes the texts this action has per calibration code
   * @param fallbackKey what failed, for any other failure
   */
  private rejectionText(
    failure: unknown,
    codes: Partial<Record<CalibrationErrorCode, string>>,
    fallbackKey: string,
  ): string {
    const code = calibrationErrorCode(failure);
    const key = code ? codes[code] : undefined;
    return key ? this.i18n.t(key) : userErrorMessage(failure, this.i18n, this.i18n.t(fallbackKey));
  }

  /**
   * @param kept the teacher's choice on the previous preview, if any: a new preview keeps it
   *   (minus the challenges that stopped being migrable) instead of checking everything again
   */
  private requestPreview(
    groupId: string,
    runId: string,
    message: string | null,
    kept?: ReadonlySet<string>,
  ): void {
    this.activation.set({
      groupId,
      runId,
      phase: 'loading',
      preview: null,
      selected: new Set(),
      kept,
      message,
    });
    this.runs
      .preview(this.courseId(), runId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: preview =>
          this.activation.set({
            groupId,
            runId,
            phase: 'review',
            preview,
            // Migrable challenges are checked by default, unless the teacher already chose.
            selected: new Set(
              kept
                ? preview.migrable_challenge_ids.filter(id => kept.has(id))
                : preview.migrable_challenge_ids,
            ),
            message,
          }),
        error: (failure: unknown) => {
          this.activation.set({
            groupId,
            runId,
            phase: 'review',
            preview: null,
            selected: new Set(),
            kept,
            message: this.rejectionText(
              failure,
              ACTIVATION_ERRORS,
              'courses.calibration.errors.previewFailed',
            ),
          });
        },
      });
  }
}
