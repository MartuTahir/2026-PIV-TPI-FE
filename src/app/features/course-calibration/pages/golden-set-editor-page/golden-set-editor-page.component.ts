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
import { Router, RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericEmptyState,
  GenericIcon,
  GenericConfirmModal,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import {
  failureAnswer,
  GoldenSetCase,
  isDimension,
  isNotFound,
  MAX_CASES,
  MIN_CASES,
  scoresComplete,
} from '../../data-access/calibration.models';
import {
  CourseCalibrationRunsService,
  CourseGoldenSetsService,
  IdempotencyKeys,
} from '../../data-access/course-calibration-api';
import { PublishConfirmComponent } from '../../ui/editors/publish-confirm/publish-confirm.component';
import { GoldenSetImportModalComponent } from '../../ui/golden-set-import-modal/golden-set-import-modal.component';
import { BackLinkComponent } from '../../../../shared/ui/back-link/back-link.component';
import { GoldenSetRunsPanelComponent } from '../golden-set-runs-panel/golden-set-runs-panel.component';

/** How long a case excerpt is in the list. */
const EXCERPT_LENGTH = 120;

/**
 * Golden Set editor (`/courses/:cohortId/settings/calibration/golden-sets/:versionId`).
 *
 * Lists the version's cases with whether each one has every human score, and lets the teacher add,
 * edit or remove cases while it is a draft. Publishing needs 3 to 5 complete cases; a published
 * version is read-only and changes by creating the next version.
 */
@Component({
  selector: 'app-golden-set-editor-page',
  imports: [
    BackLinkComponent,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericEmptyState,
    GenericIcon,
    GenericConfirmModal,
    GenericSkeleton,
    GoldenSetImportModalComponent,
    GoldenSetRunsPanelComponent,
    PublishConfirmComponent,
    RouterLink,
    TPipe,
  ],
  templateUrl: './golden-set-editor-page.component.html',
  styleUrl: './golden-set-editor-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoldenSetEditorPageComponent {
  private readonly facade = inject(CohortContextFacade);
  private readonly goldenSets = inject(CourseGoldenSetsService);
  private readonly runs = inject(CourseCalibrationRunsService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  /** Route param. */
  readonly versionId = input.required<string>();

  readonly minCases = MIN_CASES;
  readonly maxCases = MAX_CASES;
  readonly courseId = computed(() => this.facade.cohort()?.id);
  readonly detail = this.goldenSets.detailResource(() => {
    const courseId = this.courseId();
    return courseId ? { courseId, versionId: this.versionId() } : undefined;
  });
  readonly active = this.runs.activeResource(() => this.courseId());

  readonly removing = signal<GoldenSetCase | null>(null);
  /** The case whose removal is in flight: `removing` is already cleared by then. */
  readonly removingId = signal<string | null>(null);
  readonly busy = signal(false);
  readonly confirmOpen = signal(false);
  readonly importOpen = signal(false);
  /** Why the last action failed, already readable; null when nothing failed. */
  readonly problem = signal<string | null>(null);
  readonly canRetry = signal(false);
  private retryFn: (() => void) | null = null;
  /** Publishing keeps its Idempotency-Key while a retry may repeat it. */
  private readonly publishKeys = new IdempotencyKeys();
  /** Creating the next version keeps its key too, for the same reason. */
  private readonly nextKeys = new IdempotencyKeys();

  readonly backHref = computed(
    () => `/courses/${this.courseId() ?? ''}/settings/calibration?tab=golden-set`,
  );

  /** The same place as a route, so the link stays in the app and keeps its query (`?tab=`). */
  readonly backTree = computed(() => this.router.parseUrl(this.backHref()));
  readonly casesBase = computed(
    () =>
      `/courses/${this.courseId() ?? ''}/settings/calibration/golden-sets/${this.versionId()}/cases`,
  );
  /** Unknown (null) while loading or after a failed load: nothing is editable until it is known. */
  readonly state = computed(() => this.detail.value()?.state ?? null);
  readonly cases = computed(() => this.detail.value()?.cases ?? []);
  readonly editable = computed(() => this.facade.canWrite() && this.state() === 'DRAFT');
  readonly canCreateNext = computed(() => this.facade.canWrite() && this.state() === 'PUBLISHED');
  readonly canAdd = computed(() => this.editable() && this.cases().length < MAX_CASES);
  readonly incomplete = computed(
    () => this.cases().filter(item => !scoresComplete(item.reference_scores)).length,
  );
  readonly countOk = computed(
    () => this.cases().length >= MIN_CASES && this.cases().length <= MAX_CASES,
  );
  readonly canPublish = computed(
    () => this.editable() && this.countOk() && this.incomplete() === 0,
  );
  /**
   * Publishing must be confirmed when the course has an active calibration, or when it could not
   * be read (only a 404 rules it out): an unknown state never skips the warning.
   */
  readonly hasActiveCalibration = computed(
    () => !!this.active.value() || (!!this.active.error() && !isNotFound(this.active.error())),
  );
  /** The active calibration is still loading: publishing waits for it. */
  readonly checkingActive = computed(
    () => this.active.isLoading() && !this.active.value() && !this.active.error(),
  );
  readonly removeOpen = computed(() => this.removing() !== null);

  /** @returns the first student message of the case, shortened */
  excerptOf(item: GoldenSetCase): string {
    const message = item.transcript.find(entry => entry.role === 'STUDENT') ?? item.transcript[0];
    const text = message?.content.trim() ?? '';
    return text.length > EXCERPT_LENGTH ? `${text.slice(0, EXCERPT_LENGTH)}…` : text;
  }

  isComplete(item: GoldenSetCase): boolean {
    return scoresComplete(item.reference_scores);
  }

  /** @param count cases a batch import added to the draft */
  onImported(count: number): void {
    this.toast.success(this.i18n.t('courses.calibration.import.done', { count }));
    this.detail.reload();
  }

  reload(): void {
    this.detail.reload();
  }

  askRemove(item: GoldenSetCase): void {
    this.problem.set(null);
    this.canRetry.set(false);
    this.retryFn = null;
    this.removing.set(item);
  }

  cancelRemove(): void {
    this.removing.set(null);
  }

  setRemoveOpen(open: boolean): void {
    if (!open) {
      this.removing.set(null);
    }
  }

  /** @param target the case to remove; the one the dialog asked about unless a retry brings it */
  confirmRemove(target: GoldenSetCase | null = this.removing()): void {
    const courseId = this.courseId();
    if (!courseId || !target || this.busy()) {
      return;
    }
    this.busy.set(true);
    this.removingId.set(target.id);
    this.goldenSets
      .deleteCase(courseId, this.versionId(), target.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.removing.set(null);
          this.removingId.set(null);
          this.toast.success(
            this.i18n.t('courses.calibration.goldenSetEditor.toast.removed', {
              order: target.order + 1,
            }),
          );
          this.detail.reload();
        },
        error: (failure: unknown) => {
          this.busy.set(false);
          this.removing.set(null);
          this.removingId.set(null);
          this.problem.set(this.describe(failure, 'remove'));
          // `removing` was cleared above, so the retry carries the case itself.
          this.retryFn = (): void => {
            this.confirmRemove(target);
          };
          this.canRetry.set(true);
        },
      });
  }

  /** With an active calibration the teacher confirms that publishing suspends it. */
  requestPublish(): void {
    if (this.checkingActive()) {
      return;
    }
    this.problem.set(null);
    this.canRetry.set(false);
    this.retryFn = null;
    if (!this.canPublish()) {
      this.problem.set(
        this.i18n.t(
          this.countOk()
            ? 'courses.calibration.goldenSetEditor.errors.incompleteScores'
            : 'courses.calibration.goldenSetEditor.errors.caseCount',
          { min: MIN_CASES, max: MAX_CASES },
        ),
      );
      return;
    }
    if (this.hasActiveCalibration()) {
      this.confirmOpen.set(true);
      return;
    }
    this.publish();
  }

  publish(): void {
    const courseId = this.courseId();
    if (!courseId || this.busy()) {
      return;
    }
    this.busy.set(true);
    const versionId = this.versionId();
    this.publishKeys
      .send(`${courseId}|${versionId}`, key => this.goldenSets.publish(courseId, versionId, key))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.confirmOpen.set(false);
          this.toast.success(this.i18n.t('courses.calibration.goldenSetEditor.toast.published'));
          this.detail.reload();
        },
        error: (failure: unknown) => {
          this.busy.set(false);
          this.confirmOpen.set(false);
          this.problem.set(this.describe(failure, 'publish'));
          this.retryFn = (): void => {
            this.publish();
          };
          this.canRetry.set(true);
        },
      });
  }

  retryLastAction(): void {
    if (this.retryFn) {
      const fn = this.retryFn;
      this.problem.set(null);
      this.canRetry.set(false);
      this.retryFn = null;
      fn();
    }
  }

  createNextVersion(): void {
    const courseId = this.courseId();
    if (!courseId) {
      return;
    }
    this.busy.set(true);
    const versionId = this.versionId();
    this.nextKeys
      .send(`${courseId}|${versionId}`, key =>
        this.goldenSets.nextVersion(courseId, versionId, key),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: created => {
          this.busy.set(false);
          void this.router.navigate([
            '/courses',
            courseId,
            'settings',
            'calibration',
            'golden-sets',
            created.id,
          ]);
        },
        error: (failure: unknown) => {
          this.busy.set(false);
          this.problem.set(this.describe(failure, 'next'));
          this.retryFn = (): void => {
            this.createNextVersion();
          };
          this.canRetry.set(true);
        },
      });
  }

  /**
   * Readable copy for a failure, decided by status and the reference-score `field`; the server's
   * detail is never shown as is.
   */
  private describe(failure: unknown, action: 'remove' | 'publish' | 'next'): string {
    const answer = failureAnswer(failure);
    if (answer) {
      const field = answer.body?.['field'];
      // Only a dimension key names a score; any other field gets the generic text.
      if (answer.status === 400 && isDimension(field)) {
        return this.i18n.t('courses.calibration.goldenSetEditor.errors.score', {
          dimension: this.i18n.t(`courses.calibration.rubricEditor.dimensions.${field}`),
        });
      }
      if (answer.status === 409) {
        // Publish answers 409 for a wrong case count or a version that is no longer a draft. The
        // count is checked here first, so with a valid count on screen the state is what changed.
        return action === 'publish' && !this.countOk()
          ? this.i18n.t('courses.calibration.goldenSetEditor.errors.caseCount', {
              min: MIN_CASES,
              max: MAX_CASES,
            })
          : action === 'next'
            ? this.i18n.t('courses.calibration.goldenSetEditor.errors.nextConflict')
            : this.i18n.t('courses.calibration.goldenSetEditor.errors.notDraft');
      }
      if (answer.status === 403) {
        return this.i18n.t('courses.calibration.goldenSetEditor.errors.forbidden');
      }
    }
    return this.i18n.t('courses.calibration.goldenSetEditor.errors.generic');
  }
}
