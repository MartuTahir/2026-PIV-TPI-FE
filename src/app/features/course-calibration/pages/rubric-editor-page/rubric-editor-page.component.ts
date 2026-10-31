import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, map, Observable, of, switchMap } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericConfirmModal,
  GenericEmptyState,
  GenericInput,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { LeaveConfirmable } from '../../../../core/guards/unsaved-changes.guard';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import {
  Dimension,
  DIMENSIONS,
  failureAnswer,
  isNotFound,
  Level,
  RubricAnchor,
  RubricDimension,
  weightBalance,
} from '../../data-access/calibration.models';
import {
  CourseCalibrationRunsService,
  CourseRubricsService,
  IdempotencyKeys,
  QUIET_WIRE,
} from '../../data-access/course-calibration-api';
import {
  balanceMessage,
  dimensionLabel,
  dimensionSummary,
  emptyAnchor,
  institutionalDimensions,
  institutionalRubricErrors,
  parseNumber,
} from '../../data-access/rubric-editing';
import { PublishConfirmComponent } from '../../ui/editors/publish-confirm/publish-confirm.component';
import { BackLinkComponent } from '../../../../shared/ui/back-link/back-link.component';
import { RubricDimensionFieldsComponent } from '../../ui/rubric-dimension-fields/rubric-dimension-fields.component';

/** A field that failed the publish check, addressed as `KEY.field` (`AUTONOMY.weight`). */
type FieldErrors = Readonly<Record<string, string>>;

/**
 * @param name the rubric's name
 * @param dimensions its dimensions while editing
 * @returns what a save would send, as text, to tell whether the editor holds unsaved edits
 */
function snapshotOf(name: string, dimensions: readonly RubricDimension[]): string {
  return JSON.stringify({ name: name.trim(), dimensions });
}

/**
 * Course rubric editor (`/courses/:cohortId/ai-consumption/calibration/rubrics/:versionId`).
 *
 * The five institutional dimensions are fixed; the teacher writes each criterion, its weight
 * and the low/medium/high anchors. Weights must add up to exactly 100 and are never completed
 * for the teacher: the summary says how much is missing or extra. A published version is
 * read-only; changing it means creating the next version.
 */
@Component({
  selector: 'app-rubric-editor-page',
  imports: [
    BackLinkComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericConfirmModal,
    GenericEmptyState,
    GenericInput,
    GenericSkeleton,
    PublishConfirmComponent,
    RubricDimensionFieldsComponent,
    TPipe,
  ],
  templateUrl: './rubric-editor-page.component.html',
  styleUrl: './rubric-editor-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:beforeunload)': 'onBeforeUnload($event)' },
})
export class RubricEditorPageComponent implements LeaveConfirmable {
  private readonly facade = inject(CohortContextFacade);
  private readonly rubrics = inject(CourseRubricsService);
  private readonly runs = inject(CourseCalibrationRunsService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly destroyRef = inject(DestroyRef);

  /** Route param. */
  readonly versionId = input.required<string>();

  readonly courseId = computed(() => this.facade.cohort()?.id);
  /** The page shows a failed read of the rubric itself. */
  readonly rubric = this.rubrics.rubricResource(() => {
    const courseId = this.courseId();
    return courseId ? { courseId, versionId: this.versionId() } : undefined;
  }, QUIET_WIRE);
  /** A 404 means no active calibration; any other failure only makes publishing ask first. */
  readonly active = this.runs.activeResource(() => this.courseId(), QUIET_WIRE);

  readonly name = linkedSignal(() => this.rubric.value()?.name ?? '');
  readonly dimensions = linkedSignal<RubricDimension[]>(() =>
    institutionalDimensions(this.rubric.value()?.dimensions),
  );
  readonly revision = linkedSignal(() => this.rubric.value()?.revision ?? 0);
  /** The rubric as it was last read or saved; a new read of the rubric starts from it again. */
  private readonly savedSnapshot = linkedSignal(() => {
    const rubric = this.rubric.value();
    return rubric ? snapshotOf(rubric.name, institutionalDimensions(rubric.dimensions)) : null;
  });
  /** Which dimension disclosures are open; the first one starts open. */
  readonly openDimensions = signal<Readonly<Record<string, boolean>>>({ [DIMENSIONS[0]]: true });

  readonly errors = signal<FieldErrors>({});
  readonly saving = signal(false);
  readonly publishing = signal(false);
  readonly creatingNext = signal(false);
  readonly stale = signal(false);
  /** Publishing answered that the version is no longer a draft (published elsewhere). */
  readonly notDraft = signal(false);
  readonly saveError = signal(false);
  /** The draft was saved but publishing it failed for another reason than a 409. */
  readonly publishError = signal(false);
  readonly confirmOpen = signal(false);
  /** Publishing keeps its Idempotency-Key while a retry may repeat it. */
  private readonly publishKeys = new IdempotencyKeys();
  /** Creating the next version keeps its key too, for the same reason. */
  private readonly nextKeys = new IdempotencyKeys();

  readonly backHref = computed(
    () => `/courses/${this.courseId() ?? ''}/ai-consumption/calibration?tab=rubric`,
  );

  /** The same place as a route, so the link stays in the app and keeps its query (`?tab=`). */
  readonly backTree = computed(() => this.router.parseUrl(this.backHref()));
  /** Unknown (null) while loading or after a failed load: nothing is editable until it is known. */
  readonly state = computed(() => this.rubric.value()?.state ?? null);
  readonly editable = computed(() => this.facade.canWrite() && this.state() === 'DRAFT');
  readonly canCreateNext = computed(() => this.facade.canWrite() && this.state() === 'PUBLISHED');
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
  readonly balance = computed(() => weightBalance(this.dimensions()));
  readonly balanceText = computed(() => {
    this.i18n.lang();
    const { key, params } = balanceMessage(this.dimensions());
    return this.i18n.t(key, params);
  });
  readonly busy = computed(() => this.saving() || this.publishing() || this.creatingNext());
  /** The draft holds edits not saved yet. */
  readonly dirty = computed(() => {
    const saved = this.savedSnapshot();
    return (
      this.editable() && saved !== null && snapshotOf(this.name(), this.dimensions()) !== saved
    );
  });
  /** Whether the question about losing the unsaved edits is open, because the teacher is leaving. */
  readonly leaving = signal(false);
  private leaveAnswer?: (canLeave: boolean) => void;

  /**
   * Asked by the route guard before any navigation leaves the page (the sidebar, the breadcrumb,
   * the Back button): with unsaved edits it waits for the teacher's answer.
   */
  canLeave(): boolean | Promise<boolean> {
    if (!this.dirty()) {
      return true;
    }
    return new Promise<boolean>(resolve => {
      this.leaveAnswer?.(false);
      this.leaveAnswer = resolve;
      this.leaving.set(true);
    });
  }

  stayOnPage(): void {
    this.leaving.set(false);
    this.leaveAnswer?.(false);
    this.leaveAnswer = undefined;
  }

  leavePage(): void {
    this.leaving.set(false);
    this.leaveAnswer?.(true);
    this.leaveAnswer = undefined;
  }

  /** Closing or reloading the tab with unsaved edits asks the browser first. */
  onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.dirty()) {
      event.preventDefault();
    }
  }

  /** @returns the dimension's label, from the template or the default name */
  labelOf(dimension: RubricDimension): string {
    return dimensionLabel(dimension, key => this.i18n.t(key));
  }

  /** @returns the disclosure summary: weight and whether its anchors are complete */
  summaryOf(dimension: RubricDimension): string {
    return dimensionSummary(dimension, key => this.i18n.t(key));
  }

  errorOf(field: string): string {
    return this.errors()[field] ?? '';
  }

  isOpen(key: Dimension): boolean {
    return this.openDimensions()[key] ?? false;
  }

  setOpen(key: Dimension, open: boolean): void {
    this.openDimensions.update(current => ({ ...current, [key]: open }));
  }

  setName(value: string): void {
    this.name.set(value);
    this.clearErrors(field => field === 'name');
  }

  setCriterion(key: Dimension, value: string): void {
    this.patch(key, dimension => ({ ...dimension, criterion: value }));
  }

  /** The typed number is kept as is: weights are never adjusted to reach 100. */
  setWeight(key: Dimension, value: string): void {
    this.patch(key, dimension => ({ ...dimension, weight: parseNumber(value) }));
  }

  setAnchor(key: Dimension, level: Level, field: keyof RubricAnchor, value: string): void {
    this.patch(key, dimension => {
      const anchors = dimension.anchors ?? { low: null, medium: null, high: null };
      const current = anchors[level] ?? emptyAnchor();
      const next = field === 'reference_score' ? parseNumber(value) : value;
      return { ...dimension, anchors: { ...anchors, [level]: { ...current, [field]: next } } };
    });
  }

  reload(): void {
    this.stale.set(false);
    this.notDraft.set(false);
    this.publishError.set(false);
    this.rubric.reload();
  }

  save(): void {
    this.persist().subscribe(saved => {
      if (saved) {
        this.toast.success(this.i18n.t('courses.calibration.rubricEditor.toast.saved'));
      }
    });
  }

  /** Validates, then publishes; with an active calibration the teacher confirms the consequence. */
  requestPublish(): void {
    if (this.checkingActive()) {
      return;
    }
    if (!this.validate()) {
      return;
    }
    if (this.hasActiveCalibration()) {
      this.confirmOpen.set(true);
      return;
    }
    this.publish();
  }

  /** Saves the draft first, so what is published is what the teacher sees. */
  publish(): void {
    const courseId = this.courseId();
    if (!courseId || this.publishing()) {
      return;
    }
    const versionId = this.versionId();
    const intent = `${courseId}|${versionId}`;
    // After a lost publish answer the version may already be published, so the save can fail:
    // the publish is still retried with the same key and the backend replays its result.
    const retrying = this.publishKeys.isPending(intent);
    this.publishing.set(true);
    this.publishError.set(false);
    this.persist()
      .pipe(
        switchMap(saved =>
          saved || retrying
            ? this.publishKeys
                .send(intent, key => this.rubrics.publish(courseId, versionId, key))
                .pipe(map(() => true))
            : of(false),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: published => {
          this.publishing.set(false);
          this.confirmOpen.set(false);
          if (published) {
            this.stale.set(false);
            this.saveError.set(false);
            this.toast.success(this.i18n.t('courses.calibration.rubricEditor.toast.published'));
            this.rubric.reload();
          }
        },
        // Failures of the save never reach here (persist() turns them into false): this is the
        // publish. A 409 means the version stopped being a draft (published from another tab or
        // device), so the reload is offered; anything else says the publish, not the save, failed.
        error: (failure: unknown) => {
          this.publishing.set(false);
          this.confirmOpen.set(false);
          if (failureAnswer(failure)?.status === 409) {
            this.notDraft.set(true);
            return;
          }
          this.publishError.set(true);
        },
      });
  }

  createNextVersion(): void {
    const courseId = this.courseId();
    if (!courseId) {
      return;
    }
    this.creatingNext.set(true);
    const versionId = this.versionId();
    this.nextKeys
      .send(`${courseId}|${versionId}`, key => this.rubrics.nextVersion(courseId, versionId, key))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: created => {
          this.creatingNext.set(false);
          void this.router.navigate([
            '/courses',
            courseId,
            'ai-consumption',
            'calibration',
            'rubrics',
            created.id,
          ]);
        },
        error: (failure: unknown) => {
          this.creatingNext.set(false);
          this.toast.error(
            this.i18n.t(
              failureAnswer(failure)?.status === 409
                ? 'courses.calibration.rubricEditor.errors.nextConflict'
                : 'courses.calibration.rubricEditor.errors.generic',
            ),
          );
        },
      });
  }

  /**
   * Saves the draft with its revision as the optimistic lock. Failures are shown on the page.
   *
   * @returns emits true when saved, false otherwise
   */
  private persist(): Observable<boolean> {
    const courseId = this.courseId();
    if (!courseId || !this.editable()) {
      return of(false);
    }
    this.saving.set(true);
    this.stale.set(false);
    this.saveError.set(false);
    const sent = { name: this.name().trim(), dimensions: this.dimensions() };
    return this.rubrics.save(courseId, this.versionId(), this.revision(), sent).pipe(
      map(saved => {
        this.saving.set(false);
        this.revision.set(saved.revision);
        this.savedSnapshot.set(snapshotOf(sent.name, sent.dimensions));
        return true;
      }),
      catchError((failure: unknown) => {
        this.saving.set(false);
        this.handleSaveError(failure);
        return of(false);
      }),
      takeUntilDestroyed(this.destroyRef),
    );
  }

  private handleSaveError(failure: unknown): void {
    if (failureAnswer(failure)?.status === 409) {
      this.stale.set(true);
      return;
    }
    this.saveError.set(true);
  }

  /**
   * The publish check (`institutionalRubricErrors`), done first so the teacher sees where. The
   * first invalid field is revealed and focused.
   *
   * @returns whether the rubric can be published
   */
  private validate(): boolean {
    const errors = institutionalRubricErrors(
      this.name(),
      this.dimensions(),
      key => this.i18n.t(key),
      this.balanceText(),
    );
    this.errors.set(errors);
    const first = Object.keys(errors)[0];
    if (first) {
      this.reveal(first);
      return false;
    }
    return true;
  }

  /** Opens the disclosure that holds the field and moves focus to it. */
  private reveal(field: string): void {
    const key = field.split('.')[0];
    if (DIMENSIONS.includes(key as Dimension)) {
      this.setOpen(key as Dimension, true);
    }
    setTimeout(() => {
      const target = (this.host.nativeElement as HTMLElement).querySelector<HTMLElement>(
        `[data-field="${field}"] input, [data-field="${field}"] textarea`,
      );
      target?.focus();
    });
  }

  /** Fixing a field clears its own error, not the others still pending. */
  private clearErrors(matches: (field: string) => boolean): void {
    const current = this.errors();
    if (Object.keys(current).some(matches)) {
      this.errors.set(
        Object.fromEntries(Object.entries(current).filter(([field]) => !matches(field))),
      );
    }
  }

  private patch(key: Dimension, change: (dimension: RubricDimension) => RubricDimension): void {
    this.dimensions.update(list => list.map(item => (item.key === key ? change(item) : item)));
    this.clearErrors(field => field.startsWith(`${key}.`));
  }
}
