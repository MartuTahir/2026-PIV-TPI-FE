import { NgTemplateOutlet, DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericDisclosure,
  GenericDrawer,
  GenericInput,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../../core/i18n';

import { PlanDimension } from '../../data-access/grading-plan.models';
import { CatalogCriterion } from '../../data-access/rubric-document.models';

/** Why a dimension cannot be added right now. */
export type DimensionBlock = 'added' | 'notApplicable' | null;

/** A dimension offered by the dialog and the reason it may be off. */
export interface DimensionChoice {
  readonly value: PlanDimension;
  readonly blocked: DimensionBlock;
}

/** A criterion of the catalog offered by the dialog and why it may be off. */
export interface CatalogChoice {
  readonly criterion: CatalogCriterion;
  /** `added`: already in the plan; `notApplicable`: the language cannot grade it. */
  readonly blocked: 'added' | 'notApplicable' | null;
  /** The language grades it only in part. */
  readonly partial: boolean;
  /** Why the language grades it partly or not at all. */
  readonly reason: string;
}

/** A catalog category with its criteria. */
export interface CatalogChoiceCategory {
  readonly id: string;
  readonly name: string;
  readonly criteria: readonly CatalogChoice[];
}

/** What an AI criterion is made of. */
export interface NewAiCriterion {
  readonly label: string;
  readonly description: string;
}

/** What the drawer adds: a review the system makes, or a criterion the AI grades. */
export type AddDialogMode = 'system' | 'ai';

/** A removal waiting for the answer: the entry it belongs to and what it takes out. */
interface PendingRemoval {
  readonly key: string;
  readonly dimension?: PlanDimension;
  readonly criterion?: CatalogCriterion;
}

/** Example AI criteria the teacher can start from (keys under `gradingPlan.addAi.ideas`). */
const AI_IDEAS: readonly string[] = ['explains', 'classTools', 'comments'];

/**
 * Adds an evaluation to the plan. In `system` mode it lists the dimensions ("about the result")
 * and the catalog by category ("about the quality of the code"), each one that cannot be added
 * visible with its reason; it stays open so several can be added. In `ai` mode it asks for the
 * name and the description of a criterion the AI grades, with ideas to start from; the text
 * survives closing the drawer and starts over once the criterion is added.
 */
@Component({
  selector: 'app-grading-plan-add-dialog',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericDisclosure,
    GenericDrawer,
    GenericInput,
    NgTemplateOutlet,
    OverlayFocusDirective,
    GenericTextarea,
    TPipe,
  ],
  template: `
    <generic-drawer
      [open]="open()"
      (openChange)="onOpenChange($event)"
      side="right"
      [size]="mode() === 'ai' ? 'md' : 'lg'"
      [title]="
        (mode() === 'ai'
          ? 'rubricAuthoring.gradingPlan.addAi.title'
          : 'rubricAuthoring.gradingPlan.addSystem.title'
        ) | t
      "
      [subtitle]="
        (mode() === 'ai'
          ? 'rubricAuthoring.gradingPlan.addAi.subtitle'
          : 'rubricAuthoring.gradingPlan.addSystem.subtitle'
        ) | t
      "
      [closeLabel]="'rubricAuthoring.style.dialog.close' | t"
    >
      <ng-template
        #removeButton
        let-key="key"
        let-name="name"
        let-dimension="dimension"
        let-criterion="criterion"
      >
        <generic-button
          type="button"
          variant="ghost"
          size="sm"
          [destructive]="true"
          [attr.data-focus]="key + ':remove'"
          [ariaLabel]="'rubricAuthoring.gradingPlan.add.removeNamed' | t: { name }"
          [disabled]="locked()"
          (click)="askRemove(key, dimension, criterion)"
        >
          {{ 'rubricAuthoring.gradingPlan.row.remove' | t }}
        </generic-button>
      </ng-template>

      <!-- The confirmation lives inside the drawer: overlays are never stacked. -->
      <ng-template #confirmControls let-key="key" let-name="name">
        <span
          class="confirm-inline"
          role="group"
          [attr.aria-label]="'rubricAuthoring.gradingPlan.add.removeAsk' | t"
        >
          <span class="confirm-ask">{{ 'rubricAuthoring.gradingPlan.add.removeAsk' | t }}</span>
          <generic-button
            type="button"
            variant="danger"
            size="sm"
            [attr.data-focus]="key + ':yes'"
            [ariaLabel]="'rubricAuthoring.gradingPlan.add.removeYesNamed' | t: { name }"
            (click)="confirmRemove()"
          >
            {{ 'rubricAuthoring.gradingPlan.add.removeYes' | t }}
          </generic-button>
          <generic-button
            type="button"
            variant="ghost"
            size="sm"
            [attr.data-focus]="key + ':no'"
            [ariaLabel]="'rubricAuthoring.gradingPlan.add.removeNoNamed' | t: { name }"
            (click)="cancelRemove()"
          >
            {{ 'rubricAuthoring.gradingPlan.add.removeNo' | t }}
          </generic-button>
        </span>
      </ng-template>

      <div class="dialog">
        @if (full()) {
          <generic-callout tone="warning" [live]="false">
            <p>{{ 'rubricAuthoring.gradingPlan.add.full' | t }}</p>
          </generic-callout>
        }

        @if (mode() === 'system') {
          <section class="group group-result">
            <div class="section-head">
              <h3 class="sub">
                {{ 'rubricAuthoring.gradingPlan.addSystem.independent.title' | t }}
              </h3>
              <generic-badge size="sm" appearance="outline">
                {{
                  (dimensions().length === 1
                    ? 'rubricAuthoring.gradingPlan.addSystem.independent.countOne'
                    : 'rubricAuthoring.gradingPlan.addSystem.independent.count'
                  ) | t: { count: dimensions().length }
                }}
              </generic-badge>
            </div>
            <p class="hint">{{ 'rubricAuthoring.gradingPlan.addSystem.independent.hint' | t }}</p>
            <ul class="choices cards">
              @for (choice of dimensions(); track choice.value) {
                <li class="choice choice-card">
                  <div class="choice-text">
                    <strong>
                      {{ 'rubricAuthoring.dimensions.' + choice.value.toLowerCase() | t }}
                    </strong>
                    <span class="hint">
                      {{
                        (choice.blocked === 'notApplicable'
                          ? 'rubricAuthoring.gradingPlan.add.notApplicable'
                          : 'rubricAuthoring.dimensionHints.' + choice.value.toLowerCase()
                        ) | t
                      }}
                    </span>
                  </div>
                  @if (choice.blocked === 'added') {
                    <span class="choice-actions">
                      <generic-badge size="sm" appearance="outline">
                        {{ 'rubricAuthoring.gradingPlan.add.alreadyAdded' | t }}
                      </generic-badge>
                      <ng-container
                        [ngTemplateOutlet]="removeButton"
                        [ngTemplateOutletContext]="{
                          key: 'd:' + choice.value,
                          name: ('rubricAuthoring.dimensions.' + choice.value.toLowerCase() | t),
                          dimension: choice.value,
                        }"
                      />
                    </span>
                    @if (isPending('d:' + choice.value)) {
                      <div class="confirm-strip">
                        <p class="hint">{{ removeMessage() | t }}</p>
                        <ng-container
                          [ngTemplateOutlet]="confirmControls"
                          [ngTemplateOutletContext]="{
                            key: 'd:' + choice.value,
                            name: ('rubricAuthoring.dimensions.' + choice.value.toLowerCase() | t),
                          }"
                        />
                      </div>
                    }
                  } @else {
                    <generic-button
                      type="button"
                      variant="secondary"
                      size="sm"
                      [attr.data-focus]="'d:' + choice.value + ':add'"
                      [disabled]="full() || choice.blocked !== null"
                      (click)="addDimension.emit(choice.value)"
                    >
                      {{ 'rubricAuthoring.gradingPlan.add.add' | t }}
                    </generic-button>
                  }
                </li>
              }
            </ul>
          </section>

          <section class="group group-quality">
            <div class="section-head">
              <h3 class="sub">{{ 'rubricAuthoring.gradingPlan.addSystem.composite.title' | t }}</h3>
              @if (reviewCount() > 0) {
                <generic-badge size="sm" appearance="outline">
                  {{
                    (reviewCount() === 1
                      ? 'rubricAuthoring.gradingPlan.addSystem.composite.countOne'
                      : 'rubricAuthoring.gradingPlan.addSystem.composite.count'
                    ) | t: { count: reviewCount() }
                  }}
                </generic-badge>
              }
            </div>
            <div class="composite">
              <h4 class="composite-title">{{ 'rubricAuthoring.gradingPlan.quality.title' | t }}</h4>
              <p class="hint">{{ 'rubricAuthoring.gradingPlan.addSystem.composite.hint' | t }}</p>
              <div class="members">
                @for (category of catalog(); track category.id) {
                  <generic-disclosure
                    [title]="category.name"
                    [count]="category.criteria.length"
                    density="compact"
                    [flush]="true"
                  >
                    <!-- A group with one rubric is added from its header; with several, from each row. -->
                    <!--
                      A projected @if block lands in a named slot only when its content is ONE
                      element carrying the slot attribute: a nested block or a second root sends
                      the whole block to the default (body) slot, hidden while the group is closed.
                    -->
                    @if (loneAddedChoice(category); as lone) {
                      <span disclosureActions class="header-state">
                        <generic-badge size="sm" appearance="outline">
                          {{ 'rubricAuthoring.gradingPlan.add.alreadyAdded' | t }}
                        </generic-badge>
                        @if (isPending('h:' + lone.criterion.id)) {
                          <ng-container
                            [ngTemplateOutlet]="confirmControls"
                            [ngTemplateOutletContext]="{
                              key: 'h:' + lone.criterion.id,
                              name: category.name,
                            }"
                          />
                        } @else {
                          <ng-container
                            [ngTemplateOutlet]="removeButton"
                            [ngTemplateOutletContext]="{
                              key: 'h:' + lone.criterion.id,
                              name: category.name,
                              criterion: lone.criterion,
                            }"
                          />
                        }
                      </span>
                    }
                    @if (loneOpenChoice(category); as only) {
                      <generic-button
                        disclosureActions
                        type="button"
                        class="quick-add"
                        variant="secondary"
                        size="sm"
                        [ariaLabel]="
                          'rubricAuthoring.gradingPlan.add.addNamed' | t: { name: category.name }
                        "
                        [attr.data-focus]="'h:' + only.criterion.id + ':add'"
                        [disabled]="full() || only.blocked !== null"
                        (click)="addCriterion.emit(only.criterion)"
                      >
                        {{ 'rubricAuthoring.gradingPlan.add.add' | t }}
                      </generic-button>
                    }
                    <ul class="choices">
                      @for (choice of category.criteria; track choice.criterion.id) {
                        <li class="choice">
                          <div class="choice-text">
                            <strong>{{ choice.criterion.name }}</strong>
                            <span class="hint">
                              {{
                                choice.blocked === 'notApplicable'
                                  ? ('rubricAuthoring.gradingPlan.add.criterionNotApplicable' | t)
                                  : choice.criterion.description
                              }}
                            </span>
                            @if (choice.reason && choice.blocked !== 'added') {
                              <span class="hint">
                                {{
                                  'rubricAuthoring.criterion.reason' | t: { reason: choice.reason }
                                }}
                              </span>
                            }
                            @if (choice.partial) {
                              <generic-badge size="sm" appearance="outline" tone="gold">
                                {{ 'rubricAuthoring.criterion.partial' | t }}
                              </generic-badge>
                            }
                          </div>
                          @if (choice.blocked === 'added') {
                            <span class="choice-actions">
                              <generic-badge size="sm" appearance="outline">
                                {{ 'rubricAuthoring.gradingPlan.add.alreadyAdded' | t }}
                              </generic-badge>
                              <ng-container
                                [ngTemplateOutlet]="removeButton"
                                [ngTemplateOutletContext]="{
                                  key: 'r:' + choice.criterion.id,
                                  name: choice.criterion.name,
                                  criterion: choice.criterion,
                                }"
                              />
                            </span>
                            @if (isPending('r:' + choice.criterion.id)) {
                              <div class="confirm-strip">
                                <p class="hint">{{ removeMessage() | t }}</p>
                                <ng-container
                                  [ngTemplateOutlet]="confirmControls"
                                  [ngTemplateOutletContext]="{
                                    key: 'r:' + choice.criterion.id,
                                    name: choice.criterion.name,
                                  }"
                                />
                              </div>
                            }
                          } @else {
                            <generic-button
                              type="button"
                              variant="secondary"
                              size="sm"
                              [attr.data-focus]="'r:' + choice.criterion.id + ':add'"
                              [ariaLabel]="
                                'rubricAuthoring.gradingPlan.add.addNamed'
                                  | t: { name: choice.criterion.name }
                              "
                              [disabled]="full() || choice.blocked !== null"
                              (click)="addCriterion.emit(choice.criterion)"
                            >
                              {{ 'rubricAuthoring.gradingPlan.add.add' | t }}
                            </generic-button>
                          }
                        </li>
                      }
                    </ul>
                  </generic-disclosure>
                } @empty {
                  <p class="hint">{{ 'rubricAuthoring.gradingPlan.add.noCatalog' | t }}</p>
                }
              </div>
            </div>
          </section>
        } @else {
          <section class="group">
            <h3 class="sub">{{ 'rubricAuthoring.gradingPlan.addAi.ideasTitle' | t }}</h3>
            <div class="ideas">
              @for (idea of ideas; track idea) {
                <generic-button type="button" variant="secondary" size="sm" (click)="useIdea(idea)">
                  {{ 'rubricAuthoring.gradingPlan.addAi.ideas.' + idea + '.label' | t }}
                </generic-button>
              }
            </div>
          </section>
          <div class="form">
            <generic-input
              [label]="'rubricAuthoring.gradingPlan.row.aiLabel' | t"
              [placeholder]="'llmGradingRubric.criteria.labelPlaceholder' | t"
              [required]="true"
              [(value)]="aiLabel"
            />
            <generic-textarea
              [label]="'rubricAuthoring.gradingPlan.row.aiDescription' | t"
              [placeholder]="'llmGradingRubric.criteria.descriptionPlaceholder' | t"
              [hint]="'rubricAuthoring.gradingPlan.addAi.descriptionHint' | t"
              [rows]="4"
              [required]="true"
              [(value)]="aiDescription"
            />
            <generic-callout tone="info" density="compact" [live]="false">
              <p>{{ 'rubricAuthoring.gradingPlan.addAi.approveNote' | t }}</p>
            </generic-callout>
          </div>
        }
      </div>

      <div footer class="footer">
        @if (mode() === 'ai') {
          <generic-button type="button" variant="ghost" (click)="closed.emit()">
            {{ 'common.actions.cancel' | t }}
          </generic-button>
          <generic-button
            type="button"
            variant="primary"
            [disabled]="full() || !aiReady()"
            (click)="submitAi()"
          >
            {{ 'rubricAuthoring.gradingPlan.addAi.submit' | t }}
          </generic-button>
        } @else {
          <generic-button type="button" variant="secondary" (click)="closed.emit()">
            {{ 'rubricAuthoring.gradingPlan.addSystem.done' | t }}
          </generic-button>
        }
      </div>
    </generic-drawer>
  `,
  styleUrl: './grading-plan-add-dialog.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GradingPlanAddDialogComponent {
  private readonly i18n = inject(I18nPort);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  constructor() {
    // A half-made confirmation does not survive closing the drawer.
    effect(() => {
      if (!this.open()) untracked(() => this.pending.set(null));
    });
  }

  readonly open = input(false);
  /** What the drawer adds. */
  readonly mode = input<AddDialogMode>('system');
  readonly dimensions = input.required<readonly DimensionChoice[]>();
  /** The catalog by category, each criterion with what the language and the plan say about it. */
  readonly catalog = input<readonly CatalogChoiceCategory[]>([]);
  /** The plan reached its maximum number of items. */
  readonly full = input(false);

  readonly addDimension = output<PlanDimension>();
  readonly addCriterion = output<CatalogCriterion>();
  readonly addAi = output<NewAiCriterion>();
  /** The teacher confirmed taking a dimension that is in the plan out of it. */
  readonly removeDimension = output<PlanDimension>();
  /** The teacher confirmed taking a catalog criterion that is in the plan out of it. */
  readonly removeCriterion = output<CatalogCriterion>();
  readonly closed = output<void>();

  /** Items cannot be taken out while a save runs or the language metadata is missing. */
  readonly locked = input(false);
  /** Removing shares the weight of the item among the others (auto-balance is on). */
  readonly balanced = input(true);

  /** The removal waiting for the teacher's answer, inline in the drawer. */
  private readonly pending = signal<PendingRemoval | null>(null);
  protected readonly removeMessage = computed(() =>
    this.balanced()
      ? 'rubricAuthoring.gradingPlan.row.removeBalanced'
      : 'rubricAuthoring.gradingPlan.item.removeConfirm.message',
  );

  protected readonly ideas = AI_IDEAS;

  /**
   * The AI criterion being written. It survives closing the drawer without adding it (Cancel, X,
   * Escape), so reopening it gives the text back; it starts over once the criterion is added.
   */
  readonly aiLabel = signal('');
  readonly aiDescription = signal('');
  protected readonly aiReady = computed(
    () => this.aiLabel().trim() !== '' && this.aiDescription().trim() !== '',
  );

  /** Fills the form with an example criterion, which the teacher then adapts. */
  useIdea(idea: string): void {
    this.aiLabel.set(this.i18n.t(`rubricAuthoring.gradingPlan.addAi.ideas.${idea}.label`));
    this.aiDescription.set(
      this.i18n.t(`rubricAuthoring.gradingPlan.addAi.ideas.${idea}.description`),
    );
  }

  submitAi(): void {
    if (!this.aiReady()) return;
    this.addAi.emit({ label: this.aiLabel().trim(), description: this.aiDescription().trim() });
    this.aiLabel.set('');
    this.aiDescription.set('');
  }

  /** How many reviews the composite evaluation can hold: every criterion of the catalog. */
  protected readonly reviewCount = computed(() =>
    this.catalog().reduce((total, category) => total + category.criteria.length, 0),
  );

  /** The only criterion of a group, or null when the group has none or several. */
  protected loneChoice(category: CatalogChoiceCategory): CatalogChoice | null {
    return category.criteria.length === 1 ? category.criteria[0] : null;
  }

  /** The only criterion of a group while it is in the plan, shown and removed from the header. */
  protected loneAddedChoice(category: CatalogChoiceCategory): CatalogChoice | null {
    const lone = this.loneChoice(category);
    return lone !== null && lone.blocked === 'added' ? lone : null;
  }

  /** The only criterion of a group while it can still be added from the header. */
  protected loneOpenChoice(category: CatalogChoiceCategory): CatalogChoice | null {
    const lone = this.loneChoice(category);
    return lone !== null && lone.blocked !== 'added' ? lone : null;
  }

  protected isPending(key: string): boolean {
    return this.pending()?.key === key;
  }

  /** "Quitar": asks inline first, with the focus on the safe answer. */
  protected askRemove(key: string, dimension?: PlanDimension, criterion?: CatalogCriterion): void {
    if (this.locked()) return;
    this.pending.set({ key, dimension, criterion });
    this.focusEntry(`${key}:no`);
  }

  protected cancelRemove(): void {
    const pending = this.pending();
    this.pending.set(null);
    if (pending) this.focusEntry(`${pending.key}:remove`);
  }

  protected confirmRemove(): void {
    const pending = this.pending();
    this.pending.set(null);
    if (!pending || this.locked()) return;
    if (pending.dimension) this.removeDimension.emit(pending.dimension);
    else if (pending.criterion) this.removeCriterion.emit(pending.criterion);
    // The entry flips back to "Agregar": the focus follows it.
    this.focusEntry(`${pending.key}:add`);
  }

  /** Focuses a control of the drawer once the view has rendered it. */
  private focusEntry(name: string): void {
    afterNextRender(
      () => this.document.querySelector<HTMLElement>(`[data-focus="${name}"] button`)?.focus(),
      { injector: this.injector },
    );
  }

  protected onOpenChange(open: boolean): void {
    if (!open) this.closed.emit();
  }
}
