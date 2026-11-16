import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericEmptyState,
  GenericImportButton,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import { ReviewCase } from '../../data-access/bundle-review';
import { failureAnswer, LEVELS, RubricAnchor } from '../../data-access/calibration.models';
import { CourseCalibrationBundleService } from '../../data-access/calibration-bundle-api';
import {
  CourseGoldenSetsService,
  CourseRubricsService,
  IdempotencyKeys,
  QUIET_WIRE,
} from '../../data-access/course-calibration-api';
import {
  ReviewCaseCardComponent,
  ReviewDimension,
} from '../../ui/review-case-card/review-case-card.component';

/** A dimension of the draft's rubric with its weight and its three levels. */
interface DimensionView extends ReviewDimension {
  weight: number | null;
  levels: { level: string; behavior: string; score: number | null }[];
}

/** What went wrong when calibrating, to say it in words by the button. */
type RunProblem = 'forbidden' | 'providerLimits' | 'noEvaluator' | 'failed' | null;

/**
 * Review of the draft the teacher loaded, before calibrating: the dimensions with their weights and
 * levels, the skills of the draft and one card per test case. "Calibrar" starts the run from the
 * draft and follows it. Nothing here edits a score yet (that arrives with the corrections).
 */
@Component({
  selector: 'app-calibration-review-page',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericImportButton,
    GenericSkeleton,
    ReviewCaseCardComponent,
    TPipe,
  ],
  templateUrl: './calibration-review-page.component.html',
  styleUrl: './calibration-review-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalibrationReviewPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly bundleApi = inject(CourseCalibrationBundleService);
  private readonly rubricsApi = inject(CourseRubricsService);
  private readonly goldenSetsApi = inject(CourseGoldenSetsService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  /** One key per press of "Calibrar": a retry after a lost answer replays the same run. */
  private readonly runKeys = new IdempotencyKeys();
  private readonly skillKeys = new IdempotencyKeys();

  /** Route param. */
  readonly draftId = input.required<string>();

  readonly courseId = computed(() => this.facade.cohort()?.id);
  readonly canWrite = computed(() => this.facade.canWrite());

  readonly resources = this.bundleApi.resourcesResource(() => {
    const courseId = this.courseId();
    return courseId ? { courseId, draftId: this.draftId() } : undefined;
  });
  readonly rubric = this.rubricsApi.rubricResource(() => {
    const courseId = this.courseId();
    const versionId = this.resources.value()?.rubric_version_id;
    return courseId && versionId ? { courseId, versionId } : undefined;
  }, QUIET_WIRE);
  readonly goldenSet = this.goldenSetsApi.detailResource(() => {
    const courseId = this.courseId();
    const versionId = this.resources.value()?.golden_set_version_id;
    return courseId && versionId ? { courseId, versionId } : undefined;
  }, QUIET_WIRE);

  readonly dimensions = computed<DimensionView[]>(() =>
    (this.rubric.value()?.dimensions ?? []).map(dimension => ({
      key: dimension.key,
      name: dimension.label ?? dimension.criterion ?? dimension.key,
      weight: dimension.weight,
      levels: LEVELS.map(level => {
        const anchor: RubricAnchor | null | undefined = dimension.anchors?.[level];
        return {
          level,
          behavior: anchor?.behavior ?? '',
          score: anchor?.reference_score ?? null,
        };
      }).filter(item => item.behavior !== '' || item.score !== null),
    })),
  );
  readonly cases = computed<ReviewCase[]>(() =>
    [...(this.goldenSet.value()?.cases ?? [])].sort((a, b) => a.order - b.order),
  );
  readonly skillCount = computed(() => this.resources.value()?.skill_version_ids?.length ?? 0);

  /** The draft (its selection) could not be read, or has nothing to calibrate yet. */
  readonly loading = computed(
    () =>
      (this.resources.isLoading() && !this.resources.value()) ||
      (this.rubric.isLoading() && !this.rubric.value()) ||
      (this.goldenSet.isLoading() && !this.goldenSet.value()),
  );
  readonly failed = computed(() =>
    [this.resources.error(), this.rubric.error(), this.goldenSet.error()].some(
      error => error !== undefined && error !== null,
    ),
  );

  readonly calibrating = signal(false);
  readonly runProblem = signal<RunProblem>(null);
  readonly uploading = signal(false);
  readonly skillFailed = signal(false);
  readonly canCalibrate = computed(
    () => this.canWrite() && this.cases().length > 0 && !this.calibrating() && !this.loading(),
  );

  reload(): void {
    this.resources.reload();
    this.rubric.reload();
    this.goldenSet.reload();
  }

  /**
   * TODO: choosing the skills of the draft from the catalog needs the draft's skill selection
   * endpoint; until it exists the teacher attaches a Markdown file.
   *
   * @param files the file the picker gave; the first one is attached to the draft
   */
  attachSkill(files: File[]): void {
    const file = files[0];
    const courseId = this.courseId();
    if (!file || !courseId || this.uploading()) return;
    this.uploading.set(true);
    this.skillFailed.set(false);
    this.skillKeys
      .send(`${this.draftId()}|${file.name}|${file.size}|${file.lastModified}`, key =>
        this.bundleApi.attachSkill(courseId, this.draftId(), file, key),
      )
      .pipe(
        finalize(() => this.uploading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => this.resources.reload(),
        error: () => this.skillFailed.set(true),
      });
  }

  /** Starts the calibration from the draft and goes to follow it. */
  calibrate(): void {
    const courseId = this.courseId();
    if (!courseId || !this.canCalibrate()) return;
    this.calibrating.set(true);
    this.runProblem.set(null);
    this.runKeys
      .send(this.draftId(), key => this.bundleApi.startRun(courseId, this.draftId(), key))
      .pipe(
        finalize(() => this.calibrating.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: run => {
          void this.router.navigate(
            ['/courses', courseId, 'ai-consumption', 'calibration', 'runs', run.id],
            { queryParams: { draft: this.draftId() } },
          );
        },
        error: (failure: unknown) => this.runProblem.set(this.problemOf(failure)),
      });
  }

  private problemOf(failure: unknown): RunProblem {
    const answer = failureAnswer(failure);
    const code = answer?.body?.['code'];
    if (answer?.status === 403) return 'forbidden';
    if (answer?.status === 409 && code === 'PROVIDER_LIMITS_UNAVAILABLE') return 'providerLimits';
    if (answer?.status === 409 && code === 'CALIBRATED_PROVIDER_UNAVAILABLE') return 'noEvaluator';
    return 'failed';
  }
}
