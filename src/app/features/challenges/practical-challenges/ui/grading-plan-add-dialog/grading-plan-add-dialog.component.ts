import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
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
      <div class="dialog">
        @if (full()) {
          <generic-callout tone="warning" [live]="false">
            <p>{{ 'rubricAuthoring.gradingPlan.add.full' | t }}</p>
          </generic-callout>
        }

        @if (mode() === 'system') {
          <section class="group group-result">
            <h3 class="sub">{{ 'rubricAuthoring.gradingPlan.addSystem.result' | t }}</h3>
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
                          : 'rubricAuthoring.dimensionHints.' + choice.value.toLowerCase()
                        ) | t
                      }}
                    </span>
                  </div>
                  @if (choice.blocked === 'added') {
                    <generic-badge size="sm" appearance="outline">
                      {{ 'rubricAuthoring.gradingPlan.add.alreadyAdded' | t }}
                    </generic-badge>
                  } @else {
                    <generic-button
                      type="button"
                      variant="secondary"
                      size="sm"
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
            <h3 class="sub">{{ 'rubricAuthoring.gradingPlan.addSystem.quality' | t }}</h3>
            @for (category of catalog(); track category.id) {
              <generic-disclosure [title]="category.name" [count]="category.criteria.length">
                <!-- A group with one rubric is added from its header; with several, from each row. -->
                <!-- Each projected block has one root element so it lands in the header slot. -->
                @if (loneChoice(category)?.blocked === 'added') {
                  <generic-badge disclosureActions size="sm" appearance="outline">
                    {{ 'rubricAuthoring.gradingPlan.add.alreadyAdded' | t }}
                  </generic-badge>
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
                            {{ 'rubricAuthoring.criterion.reason' | t: { reason: choice.reason } }}
                          </span>
                        }
                        @if (choice.partial) {
                          <generic-badge size="sm" appearance="outline" tone="gold">
                            {{ 'rubricAuthoring.criterion.partial' | t }}
                          </generic-badge>
                        }
                      </div>
                      @if (choice.blocked === 'added') {
                        <generic-badge size="sm" appearance="outline">
                          {{ 'rubricAuthoring.gradingPlan.add.alreadyAdded' | t }}
                        </generic-badge>
                      } @else {
                        <generic-button
                          type="button"
                          variant="secondary"
                          size="sm"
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
  readonly closed = output<void>();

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

  /** The only criterion of a group, or null when the group has none or several. */
  protected loneChoice(category: CatalogChoiceCategory): CatalogChoice | null {
    return category.criteria.length === 1 ? category.criteria[0] : null;
  }

  /** The only criterion of a group while it can still be added from the header. */
  protected loneOpenChoice(category: CatalogChoiceCategory): CatalogChoice | null {
    const lone = this.loneChoice(category);
    return lone !== null && lone.blocked !== 'added' ? lone : null;
  }

  protected onOpenChange(open: boolean): void {
    if (!open) this.closed.emit();
  }
}
