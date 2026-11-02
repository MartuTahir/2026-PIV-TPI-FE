import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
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
  GenericTitle,
} from '@2026-p4-fe/ui';

import { LeaveConfirmable } from '../../../../../../core/guards/unsaved-changes.guard';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { ToastService } from '../../../../../../core/services/toast.service';
import { Criterion } from '../../../../../course-calibration/data-access/authoring-criteria';
import {
  anchorsComplete,
  Dimension,
  DIMENSIONS,
  failureAnswer,
  Level,
  LEVELS,
  RubricAnchor,
  RubricDimension,
  weightBalance,
} from '../../../../../course-calibration/data-access/calibration.models';
import {
  balanceMessage,
  dimensionLabel,
  emptyAnchor,
  institutionalDimensions,
  institutionalRubricErrors,
  parseNumber,
} from '../../../../../course-calibration/data-access/rubric-editing';
import {
  adjustToWholeTotal,
  weightError,
} from '../../../../../course-calibration/data-access/rubric-weights';
import {
  CriteriaEditorComponent,
  CriterionEdit,
} from '../../../../../course-calibration/ui/criteria-editor/criteria-editor.component';
import {
  LevelEdit,
  LevelsEditorComponent,
  LevelView,
} from '../../../../../course-calibration/ui/levels-editor/levels-editor.component';
import { RubricTemplatesService } from '../../data-access/rubric-templates.service';
import {
  RUBRIC_TEMPLATES_PATH,
  TEMPLATE_NAME_MAX,
} from '../rubric-templates-page/rubric-templates-page.component';
import { BackLinkComponent } from '../../../../../../shared/ui/back-link/back-link.component';

/**
 * Editor of an institutional rubric template (`/admin/llm/golden-set/rubric-templates/:id`).
 *
 * Same shape and publish check as a course rubric: the five institutional dimensions, each with
 * its criterion, a whole weight from 1 to 100 and the low/medium/high levels; the weights add up
 * to exactly 100. Same visual language as the teacher's calibration: the criteria in master and
 * detail (fixed: none is added nor removed) with "Ajustar a 100", and the levels of the chosen one
 * on straight bars. A published version is read-only and changes by creating the next one.
 * Publishing only affects new course rubrics: the ones already created keep their copy.
 */
@Component({
  selector: 'app-rubric-template-editor-page',
  imports: [
    BackLinkComponent,
    CriteriaEditorComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericConfirmModal,
    GenericEmptyState,
    GenericInput,
    GenericSkeleton,
    GenericTitle,
    LevelsEditorComponent,
    TPipe,
  ],
  templateUrl: './rubric-template-editor-page.component.html',
  styleUrl: './rubric-template-editor-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RubricTemplateEditorPageComponent implements LeaveConfirmable {
  private readonly service = inject(RubricTemplatesService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);
  private readonly router = inject(Router);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly destroyRef = inject(DestroyRef);

  /** Route param. */
  readonly id = input.required<string>();

  readonly backHref = RUBRIC_TEMPLATES_PATH;
  readonly nameMax = TEMPLATE_NAME_MAX;
  readonly template = this.service.templateResource(() => this.id());

  readonly name = linkedSignal(() => this.template.value()?.name ?? '');
  readonly dimensions = linkedSignal<RubricDimension[]>(() =>
    institutionalDimensions(this.template.value()?.dimensions),
  );
  readonly revision = linkedSignal(() => this.template.value()?.revision ?? 0);
  /** The dimension on display in the criteria and its levels; the first one to begin with. */
  readonly selected = linkedSignal(() => {
    this.id();
    return 0;
  });

  // The route reuses this component when only `:id` changes (next version): every piece of
  // editor state below starts over with the new id, like the linked form fields above.
  readonly errors = linkedSignal<Readonly<Record<string, string>>>(() => {
    this.id();
    return {};
  });
  readonly saving = signal(false);
  readonly publishing = signal(false);
  readonly creatingNext = signal(false);
  /** Someone else saved the draft first (409 on save): the admin reloads it. */
  readonly stale = linkedSignal(() => {
    this.id();
    return false;
  });
  /** The version stopped being a draft (published elsewhere). */
  readonly notDraft = linkedSignal(() => {
    this.id();
    return false;
  });
  readonly saveError = linkedSignal(() => {
    this.id();
    return false;
  });
  /** The draft was saved but publishing it failed for another reason. */
  readonly publishError = linkedSignal(() => {
    this.id();
    return false;
  });

  /** Unknown (null) while loading or after a failed load: nothing is editable until it is known. */
  readonly state = computed(() => this.template.value()?.state ?? null);
  readonly editable = computed(() => this.state() === 'DRAFT');
  readonly canCreateNext = computed(() => this.state() === 'PUBLISHED');
  readonly balance = computed(() => weightBalance(this.dimensions()));
  readonly balanceText = computed(() => {
    this.i18n.lang();
    const { key, params } = balanceMessage(this.dimensions());
    return this.i18n.t(key, params);
  });
  readonly busy = computed(() => this.saving() || this.publishing() || this.creatingNext());

  /** The dimensions as the criteria editor shows them: fixed name, criterion and weight. */
  readonly criteria = computed<Criterion[]>(() => {
    this.i18n.lang();
    return this.dimensions().map(dimension => ({
      name: dimensionLabel(dimension, key => this.i18n.t(key)),
      weight: dimension.weight ?? 0,
      description: dimension.criterion ?? '',
    }));
  });
  readonly current = computed(() => this.dimensions()[this.selected()] ?? this.dimensions()[0]);
  /** A dot on each dimension with a wrong weight, incomplete levels or an error to fix. */
  readonly flagged = computed(() => {
    const errors = Object.keys(this.errors());
    return this.dimensions().map(
      dimension =>
        weightError(dimension.weight) !== null ||
        !anchorsComplete(dimension.anchors) ||
        errors.some(field => field.startsWith(`${dimension.key}.`)),
    );
  });
  readonly weightErrorText = computed(() => {
    const key = this.current()?.key;
    return key ? this.errorOf(`${key}.weight`) : '';
  });
  /** The three levels of the dimension on display. */
  readonly levels = computed<{ levels: LevelView[] }>(() => {
    const anchors = this.current()?.anchors;
    return {
      levels: LEVELS.map(level => {
        const anchor = anchors?.[level] ?? emptyAnchor();
        return {
          behavior: anchor.behavior ?? '',
          example: anchor.example ?? '',
          score: anchor.reference_score,
        };
      }),
    };
  });
  /** The errors of the dimension on display, by `<level>.<field>`. */
  readonly levelErrors = computed(() => {
    const prefix = `${this.current()?.key}.`;
    return Object.fromEntries(
      Object.entries(this.errors())
        .filter(([field]) => field.startsWith(prefix))
        .map(([field, text]) => [field.slice(prefix.length), text]),
    );
  });

  /** The draft as it came, or as it was last saved, to tell what changed since. */
  private readonly savedSnapshot = linkedSignal(() => {
    const version = this.template.value();
    return snapshotOf(version?.name ?? '', institutionalDimensions(version?.dimensions));
  });
  /** The draft holds changes that were not saved. */
  readonly dirty = computed(
    () => this.editable() && snapshotOf(this.name(), this.dimensions()) !== this.savedSnapshot(),
  );

  /** "Publicar" was pressed on a valid draft: it goes ahead once the admin confirms it. */
  readonly confirmingPublish = signal(false);
  /** The "leave without saving?" question is open. */
  readonly confirmingLeave = signal(false);
  private leaveAnswer?: (leave: boolean) => void;

  constructor() {
    // Closing or reloading the tab with unsaved changes: the browser asks with its own text.
    effect(onCleanup => {
      if (!this.dirty() || typeof window === 'undefined') return;
      const handler = (event: BeforeUnloadEvent): void => {
        event.preventDefault();
        event.returnValue = '';
      };
      window.addEventListener('beforeunload', handler);
      onCleanup(() => window.removeEventListener('beforeunload', handler));
    });
  }

  /**
   * Asked by `unsavedChangesGuard` before any navigation leaves the page: with unsaved changes it
   * holds the navigation until the admin answers the question.
   */
  canLeave(): boolean | Promise<boolean> {
    if (!this.dirty() || this.busy()) {
      return true;
    }
    this.leaveAnswer?.(false);
    return new Promise<boolean>(resolve => {
      this.leaveAnswer = resolve;
      this.confirmingLeave.set(true);
    });
  }

  /** "Salir sin guardar": the held navigation goes on. */
  leave(): void {
    this.answerLeave(true);
  }

  /** "Seguir editando": the navigation is dropped and the draft stays as it is. */
  stay(): void {
    this.answerLeave(false);
  }

  errorOf(field: string): string {
    return this.errors()[field] ?? '';
  }

  select(index: number): void {
    this.selected.set(Math.max(0, Math.min(index, this.dimensions().length - 1)));
  }

  /** The arrows of the levels go through the dimensions in a loop. */
  move(delta: number): void {
    const count = this.dimensions().length;
    this.selected.update(index => (index + delta + count) % count);
  }

  /** A change in the criteria editor: only the criterion and the weight can change. */
  editCriterion(edit: CriterionEdit): void {
    const key = this.dimensions()[edit.index]?.key;
    if (!key || !this.editable()) return;
    if (edit.field === 'description') this.setCriterion(key, String(edit.value));
    if (edit.field === 'weight') this.setWeight(key, String(edit.value));
  }

  /** "Ajustar a 100": the weights scale in proportion, whole and at least 1. */
  adjustWeights(): void {
    if (!this.editable()) return;
    const adjusted = adjustToWholeTotal(this.dimensions().map(dimension => dimension.weight));
    this.dimensions.update(list =>
      list.map((dimension, index) => ({ ...dimension, weight: adjusted[index] })),
    );
    this.clearErrors(field => field.endsWith('.weight'));
  }

  changeLevel(edit: LevelEdit): void {
    const key = this.current()?.key;
    const level = LEVELS[edit.level];
    if (!key || !level || !this.editable()) return;
    const { behavior, example, score } = edit.patch;
    if (behavior !== undefined) this.setAnchor(key, level, 'behavior', behavior);
    if (example !== undefined) this.setAnchor(key, level, 'example', example);
    if (score !== undefined) this.setAnchor(key, level, 'reference_score', String(score));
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
    this.template.reload();
  }

  save(): void {
    this.persist().subscribe(saved => {
      if (saved) {
        this.toast.success(this.i18n.t('admin.rubricTemplates.editor.saved'));
      }
    });
  }

  /**
   * "Publicar": a published version cannot be edited nor deleted, so a valid draft is published
   * only once the admin confirms it. An invalid one shows its first problem instead.
   */
  requestPublish(): void {
    if (this.validate()) {
      this.confirmingPublish.set(true);
    }
  }

  /** The admin confirmed: the draft is saved and published. */
  confirmPublish(): void {
    this.confirmingPublish.set(false);
    this.publish();
  }

  cancelPublish(): void {
    this.confirmingPublish.set(false);
  }

  /** Saves the draft, publishes it and goes back to the templates: the editor has nothing left. */
  publish(): void {
    if (!this.validate()) {
      return;
    }
    this.publishing.set(true);
    this.publishError.set(false);
    this.persist()
      .pipe(
        switchMap(saved =>
          saved ? this.service.publish(this.id()).pipe(map(() => true)) : of(false),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: published => {
          this.publishing.set(false);
          if (published) {
            this.toast.success(this.i18n.t('admin.rubricTemplates.editor.published'));
            // Published: the list shows the version as published. If the navigation is refused the
            // editor reloads, so it never keeps showing a draft that no longer is one.
            void this.router.navigateByUrl(RUBRIC_TEMPLATES_PATH).then(moved => {
              if (!moved) {
                this.template.reload();
              }
            });
          }
        },
        // Save failures are shown by persist(); this is the publish. A 409 means the version is
        // no longer a draft; a 422 that the backend rejected the content; both offer a reload.
        error: (failure: unknown) => {
          this.publishing.set(false);
          if (failureAnswer(failure)?.status === 409) {
            this.notDraft.set(true);
            return;
          }
          this.publishError.set(true);
        },
      });
  }

  createNextVersion(): void {
    this.creatingNext.set(true);
    this.service
      .nextVersion(this.id())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: created => {
          this.creatingNext.set(false);
          void this.router.navigateByUrl(
            `${RUBRIC_TEMPLATES_PATH}/${encodeURIComponent(created.id)}`,
          );
        },
        error: (failure: unknown) => {
          this.creatingNext.set(false);
          const status = failureAnswer(failure)?.status;
          const key =
            status === 409
              ? 'admin.rubricTemplates.errors.nextConflict'
              : status === 403
                ? 'admin.rubricTemplates.errors.forbidden'
                : status === 0
                  ? 'admin.rubricTemplates.errors.network'
                  : 'admin.rubricTemplates.errors.generic';
          this.toast.error(this.i18n.t(key));
        },
      });
  }

  /**
   * Saves the draft with its revision as the optimistic lock. Failures are shown on the page.
   *
   * @returns emits true when saved, false otherwise
   */
  private persist(): Observable<boolean> {
    if (!this.editable()) {
      return of(false);
    }
    this.saving.set(true);
    this.stale.set(false);
    this.saveError.set(false);
    const sent = snapshotOf(this.name(), this.dimensions());
    return this.service
      .save(this.id(), this.revision(), { name: this.name().trim(), dimensions: this.dimensions() })
      .pipe(
        map(saved => {
          this.saving.set(false);
          this.revision.set(saved.revision);
          // What was sent is saved: leaving now does not ask about it.
          this.savedSnapshot.set(sent);
          return true;
        }),
        catchError((failure: unknown) => {
          this.saving.set(false);
          if (failureAnswer(failure)?.status === 409) {
            this.stale.set(true);
          } else {
            this.saveError.set(true);
          }
          return of(false);
        }),
        takeUntilDestroyed(this.destroyRef),
      );
  }

  /** @returns whether the template can be published; otherwise reveals the first invalid field */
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

  /** Shows the dimension that holds the field and moves focus to it. */
  private reveal(field: string): void {
    const [key, ...rest] = field.split('.');
    let target = field;
    if (DIMENSIONS.includes(key as Dimension)) {
      this.select(DIMENSIONS.indexOf(key as Dimension));
      target = rest.join('.');
    }
    setTimeout(() => {
      const element = (this.host.nativeElement as HTMLElement).querySelector<HTMLElement>(
        `[data-field="${target}"] input, [data-field="${target}"] textarea`,
      );
      element?.focus();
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

  private answerLeave(leave: boolean): void {
    this.confirmingLeave.set(false);
    this.leaveAnswer?.(leave);
    this.leaveAnswer = undefined;
  }
}

/** What the editor would save, as text, to compare two states of the draft. */
function snapshotOf(name: string, dimensions: readonly RubricDimension[]): string {
  return JSON.stringify({ name: name.trim(), dimensions });
}
