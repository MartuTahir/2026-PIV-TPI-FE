import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  linkedSignal,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericDisclosure,
  GenericEmptyState,
  GenericInput,
  GenericProgress,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  Tone,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import {
  failureAnswer,
  formatScore,
  isNotFound,
  MIN_CASES,
  nextPollDelay,
} from '../../data-access/calibration.models';
import { CourseShadowRunsService } from '../../data-access/catalogs-api';
import {
  isShadowFinished,
  SHADOW_DEFAULT_SAMPLE,
  SHADOW_DEFAULT_THRESHOLD,
  SHADOW_SOURCES,
  ShadowRun,
  ShadowRunRequest,
  ShadowSource,
  ShadowState,
} from '../../data-access/catalogs.models';
import {
  CourseCalibrationRunsService,
  CourseGoldenSetsService,
  CourseRubricsService,
  IdempotencyKeys,
  mayRetry,
  QUIET_WIRE,
} from '../../data-access/course-calibration-api';

const STATE_TONE: Record<ShadowState, Tone> = {
  QUEUED: 'neutral',
  RUNNING: 'primary',
  COMPLETED: 'success',
  FAILED: 'danger',
};

/**
 * Shadow runs of a course (`/courses/:cohortId/ai-consumption/calibration/shadow-runs`).
 *
 * A candidate rubric grades the same cases as the active calibration (a Golden Set or a sample of
 * tutor conversations) without changing anything; the summary says how far apart they are and
 * whether to calibrate with the candidate. The list is followed while a run is queued or running.
 */
@Component({
  selector: 'app-shadow-runs-page',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericDisclosure,
    GenericEmptyState,
    GenericInput,
    GenericProgress,
    GenericSelect,
    GenericSkeleton,
    TPipe,
  ],
  templateUrl: './shadow-runs-page.component.html',
  styleUrl: './shadow-runs-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShadowRunsPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly shadow = inject(CourseShadowRunsService);
  private readonly rubricsApi = inject(CourseRubricsService);
  private readonly runsApi = inject(CourseCalibrationRunsService);
  private readonly goldenSetsApi = inject(CourseGoldenSetsService);
  private readonly i18n = inject(I18nPort);
  private readonly regionalFormat = inject(RegionalFormatService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly courseId = computed(() => this.facade.cohort()?.id);
  readonly canWrite = computed(() => this.facade.canWrite());
  readonly runs = this.shadow.runsResource(() => this.courseId());
  readonly rubrics = this.rubricsApi.rubricsResource(() => this.courseId(), QUIET_WIRE);
  /** A 404 is the "no active calibration" state the page explains. */
  readonly active = this.runsApi.activeResource(() => this.courseId(), QUIET_WIRE);
  /** 404 means the course has no active calibration: nothing to compare with yet. */
  readonly noActive = computed(() => isNotFound(this.active.error()));
  readonly goldenSets = this.goldenSetsApi.goldenSetsResource(() => this.courseId());

  /** The last runs that loaded: a failed check keeps them on screen while polling recovers. */
  private readonly knownRuns = linkedSignal<ShadowRun[] | undefined, ShadowRun[]>({
    source: () => this.runs.value()?.items,
    computation: (items, previous) => items ?? previous?.value ?? [],
  });
  readonly sortedRuns = computed(() =>
    [...this.knownRuns()].sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? '')),
  );
  readonly anyRunning = computed(() => this.sortedRuns().some(run => !isShadowFinished(run.state)));

  readonly rubricOptions = computed<GenericSelectOption[]>(() =>
    // Any version of the course may be tried, a draft too. The active calibration's rubric is
    // the baseline: choosing it answers 422, which the form explains.
    [...(this.rubrics.value()?.items ?? [])]
      .sort((a, b) => b.version - a.version)
      .map(rubric => ({
        value: rubric.id,
        label: this.i18n.t('courses.calibration.shadow.candidateOption', {
          name: rubric.name,
          version: rubric.version,
          state: this.i18n.t(`courses.calibration.states.${rubric.state}`),
        }),
      })),
  );
  readonly goldenSetOptions = computed<GenericSelectOption[]>(() =>
    (this.goldenSets.value()?.items ?? [])
      .filter(set => set.state === 'PUBLISHED' && (set.cases?.length ?? 0) >= MIN_CASES)
      .map(set => ({
        value: set.id,
        label: this.i18n.t('courses.calibration.start.goldenSetOption', {
          name: set.name,
          version: set.version,
          count: set.cases?.length ?? 0,
        }),
      })),
  );
  readonly sourceOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return SHADOW_SOURCES.map(source => ({
      value: source,
      label: this.i18n.t(`courses.calibration.shadow.source.${source}`),
    }));
  });

  readonly candidateId = linkedSignal(() => this.rubricOptions()[0]?.value ?? '');
  readonly source = signal<ShadowSource>('GOLDEN_SET');
  readonly goldenSetId = linkedSignal(() => this.goldenSetOptions()[0]?.value ?? '');
  /** Empty fields let the server use its defaults. */
  readonly sampleSize = signal('');
  readonly threshold = signal('');

  readonly starting = signal(false);
  readonly startError = signal<string | null>(null);
  readonly formError = computed(() => {
    const size = this.sampleSize().trim();
    if (
      size &&
      !(
        Number.isInteger(Number(size)) &&
        Number(size) >= 1 &&
        Number(size) <= SHADOW_DEFAULT_SAMPLE
      )
    ) {
      return 'courses.calibration.shadow.errors.sampleSize';
    }
    const threshold = this.threshold().trim();
    if (threshold && !(Number(threshold) > 0)) {
      return 'courses.calibration.shadow.errors.threshold';
    }
    return null;
  });
  readonly canStart = computed(
    () =>
      !this.starting() &&
      !this.noActive() &&
      !!this.candidateId() &&
      (this.source() !== 'GOLDEN_SET' || !!this.goldenSetId()) &&
      !this.formError(),
  );

  readonly defaultSample = SHADOW_DEFAULT_SAMPLE;
  readonly defaultThreshold = SHADOW_DEFAULT_THRESHOLD;

  private readonly startKeys = new IdempotencyKeys();
  private pollingSince = 0;

  constructor() {
    // Follow the list while a run is queued or running: every 3 s for a minute, then every 10 s.
    effect(onCleanup => {
      if (!this.anyRunning()) {
        this.pollingSince = 0;
        return;
      }
      const failure = this.runs.error();
      if (this.runs.isLoading() || (failure && !mayRetry(failure))) {
        return;
      }
      if (this.pollingSince === 0) {
        this.pollingSince = Date.now();
      }
      const timer = setTimeout(
        () => this.runs.reload(),
        nextPollDelay(Date.now() - this.pollingSince),
      );
      onCleanup(() => clearTimeout(timer));
    });
  }

  /** @param value the source picked */
  setSource(value: string): void {
    if ((SHADOW_SOURCES as readonly string[]).includes(value)) {
      this.source.set(value as ShadowSource);
    }
  }

  start(): void {
    const courseId = this.courseId();
    if (!courseId || !this.canStart()) {
      return;
    }
    const request: ShadowRunRequest = {
      candidate_rubric_version_id: this.candidateId(),
      source: this.source(),
      ...(this.source() === 'GOLDEN_SET' ? { golden_set_version_id: this.goldenSetId() } : {}),
      ...(this.sampleSize().trim() ? { sample_size: Number(this.sampleSize()) } : {}),
      ...(this.threshold().trim() ? { divergence_threshold: Number(this.threshold()) } : {}),
    };
    this.starting.set(true);
    this.startError.set(null);
    this.startKeys
      .send(JSON.stringify(request), key => this.shadow.start(courseId, request, key))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.starting.set(false);
          this.toast.success(this.i18n.t('courses.calibration.shadow.started'));
          this.runs.reload();
        },
        error: (failure: unknown) => {
          this.starting.set(false);
          const status = failureAnswer(failure)?.status;
          this.startError.set(
            this.i18n.t(
              status === 409
                ? 'courses.calibration.shadow.errors.noActive'
                : status === 422 || status === 400
                  ? 'courses.calibration.shadow.errors.invalid'
                  : status === 404
                    ? 'courses.calibration.shadow.errors.notFound'
                    : 'courses.calibration.errors.generic',
            ),
          );
          // A lost answer may have queued the run: show it if it did.
          this.runs.reload();
        },
      });
  }

  /** @param state a run state @returns its badge tone */
  tone(state: ShadowState): Tone {
    return STATE_TONE[state];
  }

  /**
   * @param id a rubric version
   * @returns its name and version, or "rubric not available" when the course does not list it;
   * never a piece of its id
   */
  rubricName(id: string): string {
    const rubric = this.rubrics.value()?.items.find(item => item.id === id);
    return rubric
      ? this.i18n.t('courses.calibration.start.versionOption', {
          name: rubric.name,
          version: rubric.version,
        })
      : this.i18n.t('courses.calibration.shadow.unknownRubric');
  }

  /** @param value a number of the summary @returns it with up to two decimals */
  score(value: number | null | undefined): string {
    return value === null || value === undefined ? '—' : formatScore(value, this.i18n.locale());
  }

  /** @param share a share between 0 and 1 @returns it as a percentage */
  percent(share: number): string {
    return `${formatScore(share * 100, this.i18n.locale())} %`;
  }

  /** @param iso instant @returns the instant with the configured regional format */
  date(iso: string | null | undefined): string {
    return iso ? this.regionalFormat.dateTime(iso) : '—';
  }

  retry(): void {
    this.runs.reload();
    this.rubrics.reload();
    this.goldenSets.reload();
    this.active.reload();
  }
}
