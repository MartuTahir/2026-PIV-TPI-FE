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
import { toSignal } from '@angular/core/rxjs-interop';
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
  comparisonByCase,
  differenceByCriterion,
  RUN_STATUS_TONE,
  RunStatus,
  runStatus,
  StatusTone,
} from '../../data-access/calibration-history-view';
import {
  calibrationErrorCode,
  HistoryRun,
  isFinalRun,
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
import { NewCasesModalComponent } from '../../ui/new-cases-modal/new-cases-modal.component';
import {
  RunDetail,
  RunDetailDrawerComponent,
} from '../../ui/run-detail-drawer/run-detail-drawer.component';

/** Rows of the history per page: the teachers dislike scrolling. */
const PAGE_SIZE = 5;
/** While a run is going, the history asks again this often. */
const REFRESH_MS = 10_000;

/**
 * "Lanzar calibración": pick a published rubric and the test cases prepared for it and measure the
 * evaluator again. Below, the history of the course, 5 per page, with each run's detail in a
 * drawer.
 */
@Component({
  selector: 'app-launch-calibration-page',
  imports: [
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
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly keys = new IdempotencyKeys();
  private readonly query = toSignal(this.route.queryParamMap, { requireSync: true });

  protected readonly help = CALIBRATION_HELP;
  protected readonly pageSize = PAGE_SIZE;
  protected readonly newCasesAvailable = AUTHORING_SERVER_SUPPORT.newCases;
  readonly courseId = computed(() => this.facade.cohort()?.id);
  readonly canLaunch = computed(
    () => this.facade.canWrite() && this.permissions.can('startCourseCalibration'),
  );

  private readonly packs = inject(CourseRubricPacksService).packsResource(this.courseId);
  private readonly sets = inject(CourseGoldenSetsService).goldenSetsResource(this.courseId);
  private readonly active = this.runs.activeResource(this.courseId, QUIET_WIRE);

  readonly page = signal(1);
  readonly history = this.runs.groupsResource(this.courseId, QUIET_WIRE);
  private readonly knownGroups = linkedSignal<
    { courseId: string | undefined; items: StabilityGroup[] | undefined },
    StabilityGroup[]
  >({
    source: () => ({ courseId: this.courseId(), items: this.history.value()?.items }),
    computation: ({ courseId, items }, previous) =>
      items ?? (previous && previous.source.courseId === courseId ? previous.value : []),
  });

  // ---- Choosing ---------------------------------------------------------------------------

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
          this.page.set(1);
          this.history.reload();
          this.openRun(run.id);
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

  // ---- History ---------------------------------------------------------------------------

  private readonly activeRun = inject(ChallengeCalibrationService).runResource(() => {
    const courseId = this.courseId();
    const runId = this.active.value()?.calibration_run_id;
    return courseId && runId ? { courseId, runId } : undefined;
  }, QUIET_WIRE);
  private readonly activeRubricId = computed(
    () => this.activeRun.value()?.rubric_version_id ?? null,
  );

  readonly total = computed(() => this.knownGroups().length);
  readonly firstLoad = computed(() => !this.history.value() && this.history.isLoading());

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
    const activeId = this.active.value()?.calibration_run_id ?? null;
    const start = (this.page() - 1) * PAGE_SIZE;
    return this.knownGroups()
      .slice(start, start + PAGE_SIZE)
      .map(group => {
        const run = this.groupRun(group);
        return {
          id: group.id,
          date: this.date(group.created_at ?? run?.created_at),
          rubric: this.rubricLabel(run ?? {}),
          status: this.groupStatus(group, activeId),
          difference:
            run?.mae_final === undefined
              ? '—'
              : this.i18n.t(
                  `calibrationFlow.history.points.${this.number(run.mae_final) === '1' ? 'one' : 'many'}`,
                  { count: this.number(run.mae_final) },
                ),
          detail: '',
        };
      });
  });

  /** The run that speaks for a group: the one that passed, else the first. */
  private groupRun(group: StabilityGroup): HistoryRun | undefined {
    return group.runs.find(run => run.state === 'PASSED') ?? group.runs[0];
  }

  private groupStatus(group: StabilityGroup, activeId: string | null): RunStatus {
    if (group.runs.some(run => run.id === activeId)) return 'active';
    if (group.state === 'RUNNING') return 'running';
    if (group.state === 'STABLE_PASSED') return 'passed';
    return group.runs.some(run => runStatus(run, null) === 'serverFailed')
      ? 'serverFailed'
      : 'notPassed';
  }

  /** @returns the badge tone of a status of the table */
  protected statusTone(status: unknown): StatusTone {
    return RUN_STATUS_TONE[status as RunStatus] ?? 'neutral';
  }

  // ---- Detail ----------------------------------------------------------------------------

  readonly detailOpen = signal(false);
  readonly selectedId = signal<string | null>(null);
  private readonly selectedGroup = computed(
    () =>
      this.knownGroups().find(
        group =>
          group.id === this.selectedId() || group.runs.some(run => run.id === this.selectedId()),
      ) ?? null,
  );
  private readonly selected = computed<HistoryRun | null>(() => {
    const group = this.selectedGroup();
    if (!group) return null;
    return group.runs.find(run => run.id === this.selectedId()) ?? this.groupRun(group) ?? null;
  });
  readonly runNotFound = computed(
    () =>
      !!this.selectedId() &&
      !!this.history.value() &&
      !this.history.isLoading() &&
      !this.history.error() &&
      !this.selectedGroup(),
  );
  readonly selectedGroupId = computed(() => this.selectedGroup()?.id ?? null);
  readonly runLoadError = computed(() => !!this.selectedId() && !!this.history.error());

  retryRun(): void {
    this.history.reload();
  }
  private openedFromQuery: string | null = null;
  private readonly metrics = this.runs.metricsResource(() => {
    const courseId = this.courseId();
    const run = this.selected();
    return courseId && run && isFinalRun(run.state) ? { courseId, runId: run.id } : undefined;
  }, QUIET_WIRE);

  readonly detail = computed<RunDetail | null>(() => {
    this.i18n.lang();
    const run = this.selected();
    const group = this.selectedGroup();
    const courseId = this.courseId();
    if (!group || !courseId) return null;
    const pack = this.packs.value()?.items.find(item => item.id === run?.rubric_version_id);
    const labels = new Map((pack?.dimensions ?? []).map(item => [item.key, item.label]));
    const metrics = this.metrics.value()?.metrics ?? [];
    const set = this.sets.value()?.items.find(item => item.id === run?.golden_set_version_id);
    return {
      id: run?.id ?? group.id,
      status: this.groupStatus(group, this.active.value()?.calibration_run_id ?? null),
      runs: group.runs.map(item => ({
        id: item.id,
        status: runStatus(item, this.active.value()?.calibration_run_id ?? null),
      })),
      rubric: this.rubricLabel(run ?? {}),
      date: this.date(group.created_at ?? run?.created_at),
      difference: run?.mae_final ?? null,
      progress: run?.progress ?? null,
      caseCount: set?.cases?.length ?? null,
      criteria: (pack?.dimensions ?? []).map(item => item.label),
      byCriterion: differenceByCriterion(metrics).map(item => ({
        ...item,
        name: labels.get(item.key) ?? item.key,
      })),
      byCase: comparisonByCase(metrics),
      runLink: ['/courses', courseId, 'ai-consumption', 'calibration', 'runs', run?.id ?? ''],
    };
  });

  constructor() {
    // `?run=` opens that run once, wherever it is in the history.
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
    // A run takes minutes: the history follows it while one is going.
    const refresh = interval(REFRESH_MS).subscribe(() => {
      const running = this.knownGroups().some(item => item.state === 'RUNNING');
      if (running && !this.history.isLoading()) this.history.reload();
    });
    inject(DestroyRef).onDestroy(() => refresh.unsubscribe());
  }

  openRun(id: string): void {
    this.selectedId.set(id);
    this.detailOpen.set(true);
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
    return new Intl.DateTimeFormat(this.i18n.locale(), {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(value));
  }

  private number(value: number): string {
    return new Intl.NumberFormat(this.i18n.locale(), { maximumFractionDigits: 1 }).format(value);
  }
}
