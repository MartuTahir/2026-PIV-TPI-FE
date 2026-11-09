import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { concatMap, defer, finalize, interval, Observable, of, tap } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericConfirmModal,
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

import { RegionalFormatService } from '../../../../../../core/format';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { PageComponent } from '../../../../../../core/layout/page/page.component';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import { ToastService } from '../../../../../../core/services/toast.service';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import {
  RUN_STATUS_TONE,
  RunStatus,
  runStatus,
  StatusTone,
} from '../../../../../course-calibration/data-access/calibration-history-view';
import {
  calibrationErrorCode,
  HistoryRun,
} from '../../../../../course-calibration/data-access/calibration.models';
import { CALIBRATION_HELP } from '../../../../../course-calibration/help-topics';
import {
  CasesAuthor,
  NewCasesModalComponent,
} from '../../../../../course-calibration/ui/new-cases-modal/new-cases-modal.component';
import {
  RunDetail,
  RunDetailDrawerComponent,
} from '../../../../../course-calibration/ui/run-detail-drawer/run-detail-drawer.component';
import { InstitutionalGoldenSetsService } from '../../../12-golden-set-cases/data-access/institutional-golden-sets.service';
import { CalibrationProfileService } from '../../../12-golden-set-profile/data-access/calibration-profile.service';
import {
  toEvaluatorCandidate,
  toEvaluatorCandidates,
} from '../../../13-golden-set-runs/data-access/calibration-run.models';
import { CalibrationRunsService } from '../../../13-golden-set-runs/data-access/calibration-runs.service';
import { RubricTemplatesService } from '../../../21-rubric-templates/data-access/rubric-templates.service';
import {
  candidateLabel,
  errorsByDimension,
  historyRunsOf,
  INSTITUTIONAL_CALIBRATION_PATH,
  profilePairOf,
  versionLabel,
} from '../../data-access/institutional-calibration-view';

/** Rows of the history per page, like the teacher's. */
const PAGE_SIZES = [5, 10, 20];
/** While a run is going, the history asks again this often. */
const REFRESH_MS = 10_000;

/**
 * The admin's "Lanzar calibración": the teacher's screen for the platform. The admin picks a
 * published template, a published institutional golden set and the model to calibrate; the
 * history below opens each run in the same drawer. llm-service runs with the saved profile and
 * the selected candidate, so both are saved first when they changed.
 */
@Component({
  selector: 'app-institutional-launch-page',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericConfirmModal,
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
  templateUrl: './institutional-launch-page.component.html',
  // The teacher's launch styles, so both screens look the same.
  styleUrls: [
    '../../../../../course-calibration/pages/launch-calibration-page/launch-calibration-page.component.css',
    './institutional-launch-page.component.css',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InstitutionalLaunchPageComponent {
  private readonly runs = inject(CalibrationRunsService);
  private readonly profileApi = inject(CalibrationProfileService);
  private readonly i18n = inject(I18nPort);
  private readonly format = inject(RegionalFormatService);
  private readonly toast = inject(ToastService);
  private readonly permissions = inject(PermissionsService);
  private readonly router = inject(Router);
  private readonly query = toSignal(inject(ActivatedRoute).queryParamMap, { requireSync: true });

  protected readonly help = CALIBRATION_HELP;
  protected readonly pageSizes = PAGE_SIZES;
  readonly pageSize = signal(PAGE_SIZES[0]);
  protected readonly hubPath = INSTITUTIONAL_CALIBRATION_PATH;

  private readonly profile = this.profileApi.profileResource();
  private readonly templates = inject(RubricTemplatesService).templatesResource();
  private readonly goldenSets = inject(InstitutionalGoldenSetsService).goldenSetsResource();
  private readonly candidates = this.runs.candidatesResource();
  private readonly target = this.runs.calibrationTargetResource();
  readonly history = this.runs.runsResource();

  // ---- Choosing ---------------------------------------------------------------------------

  // An httpResource throws on `value()` after a failure: every read asks `hasValue()` first.
  private readonly pair = computed(() =>
    profilePairOf(this.profile.hasValue() ? this.profile.value() : null),
  );
  private readonly targetId = computed(
    () => toEvaluatorCandidate(this.target.hasValue() ? this.target.value() : null)?.id ?? '',
  );

  readonly published = computed(() =>
    (this.templates.value()?.items ?? []).filter(item => item.state === 'PUBLISHED'),
  );
  readonly cases = computed(() =>
    (this.goldenSets.value()?.items ?? [])
      .filter(item => item.state === 'PUBLISHED')
      .sort((a, b) => b.version - a.version),
  );
  readonly models = computed(() =>
    toEvaluatorCandidates(this.candidates.hasValue() ? this.candidates.value() : null),
  );

  /** Each choice starts on the saved one, or on the first there is. */
  readonly rubricId = linkedSignal(() => this.initial(this.published(), this.pair()?.rubricId));
  readonly casesId = linkedSignal(() => this.initial(this.cases(), this.pair()?.goldenSetId));
  readonly modelId = linkedSignal(() => this.initial(this.models(), this.targetId()));

  readonly rubricOptions = computed<GenericSelectOption[]>(() =>
    this.published().map(item => ({ value: item.id, label: versionLabel(item) })),
  );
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
  readonly modelOptions = computed<GenericSelectOption[]>(() =>
    this.models().map(item => ({ value: item.id, label: candidateLabel(item) })),
  );

  /** Launching saves the platform's profile and model, so a read-only admin only looks. */
  readonly canLaunch = computed(() => this.permissions.can('startInstitutionalCalibration'));
  /** The cases for a template are written with the institutional authoring capability too. */
  readonly canWriteCases = computed(
    () => this.canLaunch() && this.permissions.can('authorInstitutionalRubric'),
  );
  readonly launching = signal(false);
  readonly launchError = signal('');

  launch(rubricId = this.rubricId(), casesId = this.casesId(), modelId = this.modelId()): void {
    if (!this.canLaunch() || !rubricId || !casesId || !modelId || this.launching()) return;
    this.launching.set(true);
    this.launchError.set('');
    // Only a profile or model that really changed counts as saved when the start fails after.
    const pair = this.pair();
    const profileChanged = pair?.rubricId !== rubricId || pair.goldenSetId !== casesId;
    const modelChanged = modelId !== this.targetId();
    let saved = false;
    this.saveProfile(rubricId, casesId)
      .pipe(
        tap(() => (saved = profileChanged)),
        concatMap(() => this.selectModel(modelId)),
        tap(() => (saved = saved || modelChanged)),
        concatMap(() => this.runs.startRun()),
        finalize(() => this.launching.set(false)),
      )
      .subscribe({
        next: run => {
          this.toast.success(this.i18n.t('calibrationFlow.confirm.started'));
          this.profile.reload();
          this.target.reload();
          this.page.set(0);
          this.history.reload();
          if (run?.id) this.openRun(run.id);
        },
        error: (failure: unknown) => {
          const code = calibrationErrorCode(failure);
          const reason = this.i18n.t(
            code
              ? `calibrationFlow.launch.errors.${code}`
              : 'calibrationFlow.launch.errors.generic',
          );
          // The profile and the model are global: say so when they were already saved.
          this.launchError.set(
            saved
              ? `${reason} ${this.i18n.t('admin.institutionalCalibration.partialSave')}`
              : reason,
          );
        },
      });
  }

  /** The teacher's "Casos de prueba nuevos": by hand, or with the platform's or another AI (P8). */
  readonly newCasesOpen = signal(false);

  writeCases(count: number, who: CasesAuthor): void {
    if (!this.canWriteCases()) return;
    void this.router.navigate([INSTITUTIONAL_CALIBRATION_PATH, 'new-cases'], {
      queryParams: { rubric: this.rubricId(), count, who },
    });
  }
  readonly rubricName = computed(() =>
    versionLabel(this.published().find(item => item.id === this.rubricId())),
  );

  private saveProfile(rubricVersionId: string, goldenSetVersionId: string): Observable<unknown> {
    const pair = this.pair();
    return pair?.rubricId === rubricVersionId && pair.goldenSetId === goldenSetVersionId
      ? of(null)
      : defer(() => this.profileApi.configure({ rubricVersionId, goldenSetVersionId }));
  }

  private selectModel(modelId: string): Observable<unknown> {
    return modelId === this.targetId()
      ? of(null)
      : defer(() => this.runs.selectForCalibration(modelId));
  }

  private initial(items: readonly { id: string }[], saved: string | undefined): string {
    return items.find(item => item.id === saved)?.id ?? items[0]?.id ?? '';
  }

  // ---- History ---------------------------------------------------------------------------

  private readonly allRuns = computed(() =>
    historyRunsOf(this.history.hasValue() ? this.history.value() : null),
  );
  readonly total = computed(() => this.allRuns().length);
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
  readonly firstLoad = computed(() => !this.history.hasValue() && this.history.isLoading());
  private readonly pageRuns = computed(() =>
    this.allRuns().slice(this.page() * this.pageSize(), (this.page() + 1) * this.pageSize()),
  );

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
    return this.pageRuns().map(run => ({
      id: run.id,
      date: this.date(run.created_at),
      rubric: this.rubricLabel(run),
      status: runStatus(run, null),
      difference: run.mae_final === undefined ? '—' : this.points(run.mae_final),
      detail: '',
    }));
  });

  /** @returns the badge tone of a status of the table */
  protected statusTone(status: unknown): StatusTone {
    return RUN_STATUS_TONE[status as RunStatus] ?? 'neutral';
  }

  // ---- Detail ----------------------------------------------------------------------------

  readonly detailOpen = signal(false);
  readonly selectedId = signal<string | null>(null);
  private readonly runDetail = this.runs.runResource(() => this.selectedId());
  private readonly detailValue = computed(() =>
    this.runDetail.hasValue() ? this.runDetail.value() : null,
  );
  private readonly selected = computed<HistoryRun | null>(
    () =>
      this.allRuns().find(item => item.id === this.selectedId()) ??
      historyRunsOf({ items: [this.detailValue()] })[0] ??
      null,
  );

  readonly detail = computed<RunDetail | null>(() => {
    this.i18n.lang();
    const run = this.selected();
    if (!run) return null;
    const template = this.templates.value()?.items.find(i => i.id === run.rubric_version_id);
    const labels = new Map(
      (template?.dimensions ?? []).map(item => [item.key as string, item.label ?? item.key]),
    );
    const set = this.goldenSets.value()?.items.find(i => i.id === run.golden_set_version_id);
    return {
      id: run.id,
      status: runStatus(run, null),
      rubric: this.rubricLabel(run),
      date: this.date(run.created_at),
      difference: run.mae_final ?? null,
      progress: run.progress ?? null,
      caseCount: set?.cases?.length ?? null,
      criteria: [...labels.values()],
      // An institutional start is one run: the same list as a course's, with a single entry.
      runs: [
        {
          id: run.id,
          status: runStatus(run, null),
          difference: run.mae_final ?? null,
          maxError: run.max_individual_error ?? null,
          byCriterion: errorsByDimension(this.detailValue()).map(item => ({
            ...item,
            name: labels.get(item.key) ?? item.key,
          })),
          // llm-service sends only the error per dimension of an institutional run, no scores.
          rows: [],
        },
      ],
    };
  });

  /** A passed institutional run makes its model the platform's evaluator on its own. */
  readonly promotionNote = computed(() => {
    this.i18n.lang();
    const detail = this.detailValue() as { evaluator_promotion?: { state?: string } | null } | null;
    const state = detail?.evaluator_promotion?.state;
    if (state === 'PROMOTED' || state === 'ACTIVATED')
      return this.i18n.t('admin.institutionalCalibration.promoted');
    return state === 'FAILED' ? this.i18n.t('admin.institutionalCalibration.promoteFailed') : '';
  });

  constructor() {
    // `?run=` (a just created rubric or set of cases) opens that run once.
    const wanted = this.query().get('run');
    if (wanted) this.openRun(wanted);
    // A run takes minutes: the history and the open detail follow it while one is going.
    const refresh = interval(REFRESH_MS).subscribe(() => {
      const running = this.allRuns().some(
        item => item.state === 'QUEUED' || item.state === 'RUNNING',
      );
      if (!running || this.history.isLoading()) return;
      this.history.reload();
      if (this.detailOpen() && this.selectedId()) this.runDetail.reload();
    });
    inject(DestroyRef).onDestroy(() => refresh.unsubscribe());
  }

  openRun(id: string): void {
    this.selectedId.set(id);
    this.detailOpen.set(true);
  }

  /** Launching an old run again changes the platform's profile and model: it asks first. */
  readonly relaunchOpen = signal(false);

  relaunchSelected(): void {
    if (this.canLaunch() && this.selected()?.rubric_version_id) this.relaunchOpen.set(true);
  }

  confirmRelaunch(): void {
    const run = this.selected();
    if (run?.rubric_version_id && run.golden_set_version_id) {
      this.launch(
        run.rubric_version_id,
        run.golden_set_version_id,
        run.model_deployment_id ?? this.modelId(),
      );
    }
  }

  private rubricLabel(run: Pick<HistoryRun, 'rubric_version_id'>): string {
    const found = this.templates.value()?.items.find(i => i.id === run.rubric_version_id);
    return versionLabel(found) || this.i18n.t('calibrationFlow.history.unknownRubric');
  }

  private date(value: string | undefined): string {
    if (!value) return '—';
    if (Number.isNaN(Date.parse(value))) return '—';
    return this.format.dateTime(value);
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
