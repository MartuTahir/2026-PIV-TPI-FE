import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericDisclosure,
  GenericDrawer,
  GenericInput,
  GenericSegmented,
  GenericSegmentedOption,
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

type Kind = 'dimension' | 'catalog' | 'ai';

/**
 * "Agregar evaluación": adds a dimension, a criterion of the catalog or a criterion the AI grades.
 * It opens as a drawer (a form) and closes once something is added. A dimension the language does
 * not weigh stays visible with its reason instead of disappearing.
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
    GenericSegmented,
    OverlayFocusDirective,
    GenericTextarea,
    TPipe,
  ],
  template: `
    <generic-drawer
      [open]="open()"
      (openChange)="onOpenChange($event)"
      side="right"
      size="lg"
      [title]="'rubricAuthoring.gradingPlan.add.title' | t"
      [subtitle]="'rubricAuthoring.gradingPlan.add.subtitle' | t"
      [closeLabel]="'rubricAuthoring.style.dialog.close' | t"
    >
      <div class="dialog">
        @if (full()) {
          <generic-callout tone="warning" [live]="false">
            <p>{{ 'rubricAuthoring.gradingPlan.add.full' | t }}</p>
          </generic-callout>
        }
        <generic-segmented
          [label]="'rubricAuthoring.gradingPlan.add.kind' | t"
          [options]="kindOptions()"
          [(value)]="kind"
        />

        @switch (kind()) {
          @case ('dimension') {
            <ul class="choices">
              @for (choice of dimensions(); track choice.value) {
                <li class="choice">
                  <div class="choice-text">
                    <strong>
                      {{ 'rubricAuthoring.dimensions.' + choice.value.toLowerCase() | t }}
                    </strong>
                    <span class="hint">
                      {{
                        (choice.blocked === 'notApplicable'
                          ? 'rubricAuthoring.gradingPlan.add.notApplicable'
                          : choice.blocked === 'added'
                            ? 'rubricAuthoring.gradingPlan.add.alreadyAdded'
                            : 'rubricAuthoring.dimensionHints.' + choice.value.toLowerCase()
                        ) | t
                      }}
                    </span>
                  </div>
                  <generic-button
                    type="button"
                    variant="secondary"
                    size="sm"
                    [disabled]="full() || choice.blocked !== null"
                    (click)="addDimension.emit(choice.value)"
                  >
                    {{ 'rubricAuthoring.gradingPlan.add.add' | t }}
                  </generic-button>
                </li>
              }
            </ul>
          }
          @case ('catalog') {
            @for (category of catalog(); track category.id) {
              <generic-disclosure flush [title]="category.name" [count]="category.criteria.length">
                <ul class="choices">
                  @for (choice of category.criteria; track choice.criterion.id) {
                    <li class="choice">
                      <div class="choice-text">
                        <strong>{{ choice.criterion.name }}</strong>
                        <span class="hint">
                          {{
                            choice.blocked === 'added'
                              ? ('rubricAuthoring.gradingPlan.add.alreadyAdded' | t)
                              : choice.blocked === 'notApplicable'
                                ? ('rubricAuthoring.gradingPlan.add.criterionNotApplicable' | t)
                                : choice.criterion.description
                          }}
                        </span>
                        @if (choice.reason && choice.blocked !== 'added') {
                          <span class="hint">
                            {{ 'rubricAuthoring.criterion.reason' | t: { reason: choice.reason } }}
                          </span>
                        }
                        @if (choice.partial) {
                          <generic-badge size="sm" appearance="outline" tone="gold">
                            {{ 'rubricAuthoring.criterion.partial' | t }}
                          </generic-badge>
                        }
                      </div>
                      <generic-button
                        type="button"
                        variant="secondary"
                        size="sm"
                        [disabled]="full() || choice.blocked !== null"
                        (click)="addCriterion.emit(choice.criterion)"
                      >
                        {{ 'rubricAuthoring.gradingPlan.add.add' | t }}
                      </generic-button>
                    </li>
                  }
                </ul>
              </generic-disclosure>
            } @empty {
              <p class="hint">{{ 'rubricAuthoring.gradingPlan.add.noCatalog' | t }}</p>
            }
          }
          @case ('ai') {
            <div class="form">
              <p class="hint">{{ 'rubricAuthoring.gradingPlan.add.aiHint' | t }}</p>
              <generic-input
                [label]="'llmGradingRubric.criteria.label' | t"
                [placeholder]="'llmGradingRubric.criteria.labelPlaceholder' | t"
                [required]="true"
                [(value)]="aiLabel"
              />
              <generic-textarea
                [label]="'llmGradingRubric.criteria.description' | t"
                [placeholder]="'llmGradingRubric.criteria.descriptionPlaceholder' | t"
                [hint]="'llmGradingRubric.criteria.descriptionHint' | t"
                [rows]="4"
                [required]="true"
                [(value)]="aiDescription"
              />
              <div>
                <generic-button
                  type="button"
                  variant="primary"
                  size="md"
                  [disabled]="full() || !aiReady()"
                  (click)="submitAi()"
                >
                  {{ 'rubricAuthoring.gradingPlan.add.add' | t }}
                </generic-button>
              </div>
            </div>
          }
        }
      </div>
    </generic-drawer>
  `,
  styleUrl: './grading-plan-add-dialog.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GradingPlanAddDialogComponent {
  private readonly i18n = inject(I18nPort);

  readonly open = input(false);
  readonly dimensions = input.required<readonly DimensionChoice[]>();
  /** The catalog by category, each criterion with what the language and the plan say about it. */
  readonly catalog = input<readonly CatalogChoiceCategory[]>([]);
  /** Whether the course lets the AI grade (an AI criterion needs it). */
  readonly aiEnabled = input(false);
  /** The plan reached its maximum number of items. */
  readonly full = input(false);

  readonly addDimension = output<PlanDimension>();
  readonly addCriterion = output<CatalogCriterion>();
  readonly addAi = output<NewAiCriterion>();
  readonly closed = output<void>();

  /** The kind being added; starts over on the first kind each time the drawer opens. */
  protected readonly kind = linkedSignal<boolean, string>({
    source: this.open,
    computation: () => 'dimension',
  });
  /**
   * The AI criterion being written. It survives closing the drawer without adding it (Cancel, X,
   * Escape), so reopening it gives the text back; it starts over once the criterion is added.
   */
  readonly aiLabel = signal('');
  readonly aiDescription = signal('');
  protected readonly aiReady = computed(
    () => this.aiLabel().trim() !== '' && this.aiDescription().trim() !== '',
  );

  protected readonly kindOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    const kinds: readonly Kind[] = this.aiEnabled()
      ? ['dimension', 'catalog', 'ai']
      : ['dimension', 'catalog'];
    return kinds.map(value => ({
      value,
      label: this.i18n.t(`rubricAuthoring.gradingPlan.add.kinds.${value}`),
    }));
  });

  submitAi(): void {
    if (!this.aiReady()) return;
    this.addAi.emit({ label: this.aiLabel().trim(), description: this.aiDescription().trim() });
    this.aiLabel.set('');
    this.aiDescription.set('');
  }

  protected onOpenChange(open: boolean): void {
    if (!open) this.closed.emit();
  }
}
