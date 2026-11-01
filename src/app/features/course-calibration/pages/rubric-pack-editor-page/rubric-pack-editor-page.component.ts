import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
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
  GenericDisclosure,
  GenericEmptyState,
  GenericInput,
  GenericConfirmModal,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { LeaveConfirmable } from '../../../../core/guards/unsaved-changes.guard';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ToastService } from '../../../../core/services/toast.service';
import { CohortContextFacade } from '../../../courses/data-access/cohort-context.facade';
import {
  failureAnswer,
  Level,
  LEVELS,
  MIN_CASES,
  RubricAnchor,
  RubricAnchors,
} from '../../data-access/calibration.models';
import { CourseRubricPacksService } from '../../data-access/catalogs-api';
import {
  PACK_KEY_MAX,
  PACK_LABEL_MAX,
  PACK_NAME_MAX,
  PackDimension,
  RubricPackInput,
} from '../../data-access/catalogs.models';
import { CourseGoldenSetsService } from '../../data-access/course-calibration-api';
import { customDimensionErrors } from '../../data-access/custom-dimensions';
import { weightTotal } from '../../data-access/rubric-weights';

/** A field that failed the check, addressed as `index.field` (`0.weight`, `1.low.behavior`). */
type FieldErrors = Readonly<Record<string, string>>;

const emptyAnchor = (): RubricAnchor => ({ behavior: '', reference_score: null, example: '' });
const emptyAnchors = (): RubricAnchors => ({
  low: emptyAnchor(),
  medium: emptyAnchor(),
  high: emptyAnchor(),
});

/**
 * @param name the pack's name
 * @param dimensions its dimensions while editing
 * @returns what a save would send, as text, to tell whether the editor holds unsaved edits
 */
function snapshotOf(name: string, dimensions: readonly PackDimension[]): string {
  return JSON.stringify({
    name: name.trim(),
    dimensions: dimensions.map(dimension => ({
      ...dimension,
      key: dimension.key.trim(),
      label: dimension.label.trim(),
      criterion: dimension.criterion.trim(),
    })),
  });
}

/** A dimension while editing: every anchor level exists. */
function editable(dimension: PackDimension): PackDimension {
  const anchors = dimension.anchors ?? emptyAnchors();
  return {
    ...dimension,
    anchors: {
      low: anchors.low ?? emptyAnchor(),
      medium: anchors.medium ?? emptyAnchor(),
      high: anchors.high ?? emptyAnchor(),
    },
  };
}

/**
 * Editor of a course rubric pack (`/courses/:cohortId/ai-consumption/calibration/rubric-packs/:versionId`).
 *
 * A pack is a modular rubric: the teacher names each dimension, its criterion, its weight and the
 * three anchors (behavior, example and score are all required, also in a draft). Weights only
 * have to add up to 100 to publish, and publishing needs a published Golden Set whose cases score
 * every dimension of the pack; a Golden Set can be derived for the pack to complete them.
 * Ported from llm-workbench's rubric pack editor.
 */
@Component({
  selector: 'app-rubric-pack-editor-page',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericDisclosure,
    GenericEmptyState,
    GenericInput,
    GenericConfirmModal,
    GenericSelect,
    GenericSkeleton,
    GenericTextarea,
    TPipe,
  ],
  templateUrl: './rubric-pack-editor-page.component.html',
  styleUrl: './rubric-pack-editor-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:beforeunload)': 'onBeforeUnload($event)' },
})
export class RubricPackEditorPageComponent implements LeaveConfirmable {
  private readonly facade = inject(CohortContextFacade);
  private readonly packs = inject(CourseRubricPacksService);
  private readonly goldenSetsApi = inject(CourseGoldenSetsService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  /** Route param. */
  readonly versionId = input.required<string>();

  readonly levels = LEVELS;
  readonly nameMax = PACK_NAME_MAX;
  readonly keyMax = PACK_KEY_MAX;
  readonly labelMax = PACK_LABEL_MAX;

  readonly courseId = computed(() => this.facade.cohort()?.id);
  readonly pack = this.packs.packResource(() => {
    const courseId = this.courseId();
    return courseId ? { courseId, versionId: this.versionId() } : undefined;
  });
  readonly goldenSets = this.goldenSetsApi.goldenSetsResource(() => this.courseId());

  readonly name = linkedSignal(() => this.pack.value()?.name ?? '');
  readonly dimensions = linkedSignal<PackDimension[]>(() =>
    (this.pack.value()?.dimensions ?? []).map(editable),
  );
  readonly revision = linkedSignal(() => this.pack.value()?.revision ?? 0);
  /** The pack as it was last read or saved; a new read of the pack starts from it again. */
  private readonly savedSnapshot = linkedSignal(() => {
    const pack = this.pack.value();
    return pack ? snapshotOf(pack.name, pack.dimensions.map(editable)) : null;
  });

  readonly state = computed(() => this.pack.value()?.state ?? null);
  readonly editable = computed(() => this.facade.canWrite() && this.state() === 'DRAFT');
  readonly canCreateNext = computed(() => this.facade.canWrite() && this.state() === 'PUBLISHED');
  readonly backHref = computed(
    () => `/courses/${this.courseId() ?? ''}/ai-consumption/calibration/rubric-packs`,
  );

  readonly totalWeight = computed(() => weightTotal(this.dimensions()).total);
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
  readonly goldenSetId = linkedSignal(() => this.goldenSetOptions()[0]?.value ?? '');

  readonly errors = signal<FieldErrors>({});
  readonly saving = signal(false);
  readonly publishing = signal(false);
  readonly deriving = signal(false);
  readonly creatingNext = signal(false);
  readonly removing = signal(false);
  readonly removeOpen = signal(false);
  /** Another device saved first (409 on PATCH): reload before editing again. */
  readonly stale = signal(false);
  /** The server refused a write and said why (its 422 detail), or the generic text. */
  readonly actionError = signal<string | null>(null);
  readonly busy = computed(
    () =>
      this.saving() ||
      this.publishing() ||
      this.deriving() ||
      this.creatingNext() ||
      this.removing(),
  );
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

  /** @param level anchor level @returns the i18n key of its heading */
  levelKey(level: string): string {
    return `courses.calibration.rubricEditor.levels.${level}`;
  }

  /** @returns the text of a number field (empty when unset) */
  numberText(value: number | null | undefined): string {
    return value === null || value === undefined ? '' : String(value);
  }

  errorOf(field: string): string {
    return this.errors()[field] ?? '';
  }

  /** @param dimension a dimension @returns its disclosure title */
  titleOf(dimension: PackDimension, index: number): string {
    return (
      dimension.label.trim() ||
      this.i18n.t('courses.calibration.packs.editor.untitled', { n: index + 1 })
    );
  }

  /** @param dimension a dimension @returns its disclosure summary */
  summaryOf(dimension: PackDimension): string {
    const key = dimension.key.trim() || '—';
    const weight = dimension.weight === null ? '—' : `${dimension.weight} %`;
    return `${key} · ${weight}`;
  }

  setName(value: string): void {
    this.name.set(value);
    this.clearErrors(field => field === 'name');
  }

  addDimension(): void {
    const taken = new Set(this.dimensions().map(dimension => dimension.key.trim()));
    let n = taken.size + 1;
    while (taken.has(`dimension_${n}`)) {
      n += 1;
    }
    this.dimensions.update(list => [
      ...list,
      { key: `dimension_${n}`, label: '', criterion: '', anchors: emptyAnchors(), weight: null },
    ]);
  }

  removeDimension(index: number): void {
    this.dimensions.update(list => list.filter((_, i) => i !== index));
    this.errors.set({});
  }

  setField(index: number, field: 'key' | 'label' | 'criterion', value: string): void {
    this.patch(index, dimension => ({ ...dimension, [field]: value }));
  }

  setWeight(index: number, value: string): void {
    this.patch(index, dimension => ({ ...dimension, weight: parseNumber(value) }));
  }

  /** @returns the anchor of a level, never null while editing */
  anchorOf(dimension: PackDimension, level: Level): RubricAnchor {
    return dimension.anchors[level] ?? emptyAnchor();
  }

  setAnchor(index: number, level: Level, field: keyof RubricAnchor, value: string): void {
    this.patch(index, dimension => {
      const current = this.anchorOf(dimension, level);
      const next = field === 'reference_score' ? parseNumber(value) : value;
      return {
        ...dimension,
        anchors: { ...dimension.anchors, [level]: { ...current, [field]: next } },
      };
    });
  }

  reload(): void {
    this.stale.set(false);
    this.actionError.set(null);
    this.pack.reload();
    this.goldenSets.reload();
  }

  save(): void {
    this.persist().subscribe(saved => {
      if (saved) {
        this.toast.success(this.i18n.t('courses.calibration.packs.editor.saved'));
      }
    });
  }

  /** Saves the draft, then publishes it with the chosen Golden Set. */
  publish(): void {
    const courseId = this.courseId();
    const goldenSetId = this.goldenSetId();
    if (!courseId || !goldenSetId || !this.validate(true)) {
      return;
    }
    this.publishing.set(true);
    this.persist()
      .pipe(
        switchMap(saved =>
          saved
            ? this.packs.publish(courseId, this.versionId(), goldenSetId).pipe(map(() => true))
            : of(false),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: published => {
          this.publishing.set(false);
          if (published) {
            this.toast.success(this.i18n.t('courses.calibration.packs.editor.published'));
            this.pack.reload();
          }
        },
        error: (failure: unknown) => {
          this.publishing.set(false);
          this.showFailure(failure, 'courses.calibration.packs.errors.notPublishable');
        },
      });
  }

  /** Makes a Golden Set draft for the pack's dimensions from the chosen one and opens it. */
  deriveGoldenSet(): void {
    const courseId = this.courseId();
    const goldenSetId = this.goldenSetId();
    if (!courseId || !goldenSetId || this.busy()) {
      return;
    }
    this.deriving.set(true);
    this.actionError.set(null);
    this.packs
      .deriveGoldenSet(courseId, this.versionId(), goldenSetId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: derived => {
          this.deriving.set(false);
          this.toast.success(
            this.i18n.t('courses.calibration.packs.editor.derived'),
            this.i18n.t('courses.calibration.packs.editor.derivedBody'),
          );
          void this.router.navigate([
            '/courses',
            courseId,
            'ai-consumption',
            'calibration',
            'golden-sets',
            derived.id,
          ]);
        },
        error: (failure: unknown) => {
          this.deriving.set(false);
          this.showFailure(failure);
        },
      });
  }

  createNextVersion(): void {
    const courseId = this.courseId();
    if (!courseId || this.busy()) {
      return;
    }
    this.creatingNext.set(true);
    this.actionError.set(null);
    this.packs
      .nextVersion(courseId, this.versionId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: created => {
          this.creatingNext.set(false);
          void this.router.navigate([
            '/courses',
            courseId,
            'ai-consumption',
            'calibration',
            'rubric-packs',
            created.id,
          ]);
        },
        error: (failure: unknown) => {
          this.creatingNext.set(false);
          this.showFailure(failure, 'courses.calibration.packs.errors.nextConflict');
        },
      });
  }

  /** Retiring removes the whole pack: only while every version is an unused draft. */
  confirmRemove(): void {
    const courseId = this.courseId();
    if (!courseId || this.busy()) {
      return;
    }
    this.removing.set(true);
    this.packs
      .remove(courseId, this.versionId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.removing.set(false);
          this.removeOpen.set(false);
          // The pack is gone: there is nothing left to save, so leaving asks nothing.
          this.savedSnapshot.set(null);
          this.toast.success(this.i18n.t('courses.calibration.packs.editor.removed'));
          void this.router.navigateByUrl(this.backHref());
        },
        error: (failure: unknown) => {
          this.removing.set(false);
          this.removeOpen.set(false);
          this.showFailure(failure, 'courses.calibration.packs.errors.removeConflict');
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
    if (!courseId || !this.editable() || !this.validate(false)) {
      return of(false);
    }
    this.saving.set(true);
    this.stale.set(false);
    this.actionError.set(null);
    const sent = this.input();
    return this.packs.save(courseId, this.versionId(), this.revision(), sent).pipe(
      map(saved => {
        this.saving.set(false);
        this.revision.set(saved.revision);
        this.savedSnapshot.set(snapshotOf(sent.name, sent.dimensions));
        return true;
      }),
      catchError((failure: unknown) => {
        this.saving.set(false);
        this.showFailure(failure);
        return of(false);
      }),
      takeUntilDestroyed(this.destroyRef),
    );
  }

  private input(): RubricPackInput {
    return {
      name: this.name().trim(),
      dimensions: this.dimensions().map(dimension => ({
        ...dimension,
        key: dimension.key.trim(),
        label: dimension.label.trim(),
        criterion: dimension.criterion.trim(),
      })),
    };
  }

  /**
   * The backend's checks, done first so the teacher sees where. A draft already needs every
   * field; publishing also needs a dimension at least and weights that add up to 100.
   *
   * @param toPublish whether the weights must add up to 100
   * @returns whether the pack passes
   */
  private validate(toPublish: boolean): boolean {
    const errors = customDimensionErrors(
      this.name(),
      this.dimensions(),
      {
        required: this.i18n.t('courses.calibration.packs.errors.required'),
        duplicateKey: this.i18n.t('courses.calibration.packs.errors.duplicateKey'),
        weight: this.i18n.t('courses.calibration.rubricEditor.errors.weight'),
        score: this.i18n.t('courses.calibration.rubricEditor.errors.score'),
        noDimensions: this.i18n.t('courses.calibration.packs.errors.noDimensions'),
        weights: total => this.i18n.t('courses.calibration.packs.errors.weights', { total }),
      },
      toPublish,
    );
    this.errors.set(errors);
    return Object.keys(errors).length === 0;
  }

  /** A 409 asks to reload; a 422 shows the server's reason; anything else is generic. */
  private showFailure(failure: unknown, conflictKey?: string): void {
    const answer = failureAnswer(failure);
    if (answer?.status === 409 && !conflictKey) {
      this.stale.set(true);
      return;
    }
    const detail = answer?.body?.['detail'];
    this.actionError.set(
      answer?.status === 409 && conflictKey
        ? this.i18n.t(conflictKey)
        : answer?.status === 422 && typeof detail === 'string'
          ? this.i18n.t('courses.calibration.packs.errors.invalid', { detail })
          : this.i18n.t('courses.calibration.errors.generic'),
    );
  }

  private patch(index: number, change: (dimension: PackDimension) => PackDimension): void {
    this.dimensions.update(list => list.map((item, i) => (i === index ? change(item) : item)));
    this.clearErrors(field => field.startsWith(`${index}.`) || field === 'dimensions');
  }

  private clearErrors(matches: (field: string) => boolean): void {
    const current = this.errors();
    if (Object.keys(current).some(matches)) {
      this.errors.set(
        Object.fromEntries(Object.entries(current).filter(([field]) => !matches(field))),
      );
    }
  }
}

/** @returns the typed number, or null when the field is empty or not a number */
function parseNumber(value: string): number | null {
  if (value.trim() === '') {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
