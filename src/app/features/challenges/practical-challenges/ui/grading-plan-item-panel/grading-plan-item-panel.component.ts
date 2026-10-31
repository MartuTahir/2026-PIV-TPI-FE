import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericDisclosure,
  GenericIcon,
  GenericIconButton,
  GenericInput,
  GenericStatusIcon,
  GenericTextarea,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';

import { PlanIssue } from '../../data-access/grading-plan-draft';
import { planIssueText } from '../../data-access/grading-plan-issue-text';
import { GradingPlanItem } from '../../data-access/grading-plan.models';
import {
  CatalogCriterion,
  CriterionParamValue,
  RUBRIC_AREAS,
  RubricArea,
  paramKey,
} from '../../data-access/rubric-document.models';
import { CriterionSupport } from '../../data-access/rubric-draft';
import { RubricStyleCheck } from '../../data-access/rubric-authoring.models';
import { DimensionExplanationComponent } from '../dimension-explanation/dimension-explanation.component';
import { RubricParamFieldComponent } from '../rubric-param-field/rubric-param-field.component';
import { RubricStyleCriteriaComponent } from '../rubric-style-criteria/rubric-style-criteria.component';
import { RubricWeightSliderComponent } from '../rubric-weight-slider/rubric-weight-slider.component';

/** What the panel can change of an item; `null` in `minimum` clears it. */
export interface PlanItemChange {
  readonly weight?: number;
  readonly minimum?: number | null;
  readonly priority?: number;
  readonly label?: string;
  readonly description?: string;
}

/** A parameter of a catalog criterion the teacher changed. */
export interface PlanParamChange {
  /** Id of the parameter as the catalog announces it (`max_statements`). */
  readonly id: string;
  readonly value: CriterionParamValue;
}

/** Reads the text of a number field; blank is `fallback`, anything else that is not a number NaN. */
const numberOf = (text: string, fallback: number | null): number | null =>
  text.trim() === '' ? fallback : Number(text);

/** Fields the panel shows an error for next to their own control. */
const FIELDS: readonly string[] = ['weight', 'minimum', 'priority', 'label', 'description'];

/**
 * Panel of one item of the grading plan: its weight on a stepper, what it looks at, when it counts
 * and the settings that apply to it (exact weight, minimum to pass, priority). A catalog criterion
 * shows what the catalog says about it and edits its parameters; an AI item edits its public label
 * and description. Presentational: the tab owns the plan and projects the prompt review of an AI
 * item that waits for approval.
 */
@Component({
  selector: 'app-grading-plan-item-panel',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericDisclosure,
    GenericIcon,
    GenericIconButton,
    GenericInput,
    GenericStatusIcon,
    GenericTextarea,
    GenericTooltip,
    DimensionExplanationComponent,
    RubricParamFieldComponent,
    RubricStyleCriteriaComponent,
    RubricWeightSliderComponent,
    TPipe,
  ],
  template: `
    <section class="panel" [attr.aria-label]="name()">
      <header class="head">
        <div class="id">
          <generic-badge size="sm" appearance="outline">
            {{ (isAi() ? 'rubricAuthoring.plan.groupAi' : 'rubricAuthoring.plan.groupSystem') | t }}
          </generic-badge>
          <h2 class="name">{{ name() }}</h2>
          @if (description(); as text) {
            <p class="desc">{{ text }}</p>
          }
        </div>
        <div class="controls">
          <app-rubric-weight-slider
            layout="field"
            [label]="name()"
            [heading]="'rubricAuthoring.plan.weightLabel' | t"
            [description]="'rubricAuthoring.gradingPlan.item.absolute' | t"
            [value]="item().weight"
            [error]="firstIssue('weight')"
            [disabled]="disabled()"
            (valueChange)="itemChange.emit({ weight: $event })"
          />
          <button
            genericIconButton
            type="button"
            [disabled]="disabled()"
            [attr.aria-label]="'rubricAuthoring.gradingPlan.item.remove' | t"
            (click)="remove.emit()"
          >
            <generic-icon name="trash" [size]="16" />
          </button>
        </div>
      </header>

      @if (firstIssue('weight'); as weightIssue) {
        <generic-callout tone="danger" density="compact" [live]="false" [title]="weightIssue" />
      }
      @if (firstIssue(null); as other) {
        <generic-callout tone="danger" density="compact" [live]="false" [title]="other" />
      }

      <generic-disclosure
        flush
        [order]="1"
        [title]="'rubricAuthoring.plan.looksAt' | t"
        [summary]="looksAtSummary()"
        [open]="true"
      >
        <div class="disclosure-content">
          @if (isDimension() && dimensionArea(); as area) {
            <!-- What the system measures in this dimension, in the professor's words. -->
            <app-dimension-explanation [area]="area" />
          }
          <div class="look">
            <generic-icon class="look-icon" [name]="isAi() ? 'bot' : 'sliders'" [size]="20" />
            <div class="look-text">
              <strong>
                {{
                  (isAi()
                    ? 'rubricAuthoring.gradingPlan.look.ai'
                    : 'rubricAuthoring.gradingPlan.look.system'
                  ) | t
                }}
              </strong>
              <span>
                {{
                  (isAi()
                    ? 'rubricAuthoring.gradingPlan.look.aiNote'
                    : 'rubricAuthoring.gradingPlan.look.systemNote'
                  ) | t
                }}
              </span>
            </div>
            @if (criterion(); as catalog) {
              <generic-tooltip [text]="catalog.description" position="left">
                <generic-button
                  variant="quiet"
                  size="sm"
                  [iconOnly]="true"
                  [ariaLabel]="'rubricAuthoring.criterion.info' | t: { name: catalog.name }"
                >
                  <generic-status-icon tone="info" [size]="16" />
                </generic-button>
              </generic-tooltip>
            }
          </div>

          @if (isAi()) {
            <div class="fields">
              <generic-input
                [label]="'llmGradingRubric.criteria.label' | t"
                [placeholder]="'llmGradingRubric.criteria.labelPlaceholder' | t"
                [value]="item().configuration.label"
                [disabled]="disabled()"
                [required]="true"
                [error]="firstIssue('label')"
                (valueChange)="itemChange.emit({ label: $event })"
              />
              <generic-textarea
                [label]="'llmGradingRubric.criteria.description' | t"
                [placeholder]="'llmGradingRubric.criteria.descriptionPlaceholder' | t"
                [hint]="'llmGradingRubric.criteria.descriptionHint' | t"
                [value]="item().configuration.description"
                [rows]="3"
                [disabled]="disabled()"
                [required]="true"
                [error]="firstIssue('description')"
                (valueChange)="itemChange.emit({ description: $event })"
              />
              <p class="line">{{ 'llmGradingRubric.criteria.id' | t: { id: item().itemId } }}</p>
            </div>
          } @else if (isStyle()) {
            <app-rubric-style-criteria
              [selected]="styleShown()"
              [available]="styleAvailable()"
              [defaults]="styleDefaults()"
              [styleWeight]="item().weight"
              [disabled]="disabled()"
              (selectedChange)="styleChange.emit($event)"
            />
          } @else if (criterion(); as catalog) {
            @if (category()) {
              <p class="line">
                <generic-badge size="sm" appearance="outline">{{ category() }}</generic-badge>
              </p>
            }
            @if (support().applicability !== 'APPLICABLE') {
              <p class="note">
                <generic-badge
                  size="sm"
                  appearance="outline"
                  [tone]="support().applicability === 'PARTIAL' ? 'gold' : 'neutral'"
                >
                  {{
                    (support().applicability === 'PARTIAL'
                      ? 'rubricAuthoring.criterion.partial'
                      : 'rubricAuthoring.criterion.notApplicable'
                    ) | t
                  }}
                </generic-badge>
                @if (support().reason) {
                  <span>
                    {{ 'rubricAuthoring.criterion.reason' | t: { reason: support().reason } }}
                  </span>
                }
              </p>
            }
            <div class="fields">
              @for (param of catalog.params; track param.id) {
                <app-rubric-param-field
                  [param]="param"
                  [value]="paramValue(param.id)"
                  [error]="firstIssue('param:' + param.id)"
                  [disabled]="disabled()"
                  (valueChange)="paramChange.emit({ id: param.id, value: $event })"
                />
              } @empty {
                <p class="line">{{ 'rubricAuthoring.gradingPlan.item.noParams' | t }}</p>
              }
            </div>
          }
        </div>
      </generic-disclosure>

      <generic-disclosure
        flush
        [order]="2"
        [title]="'rubricAuthoring.plan.whenTitle' | t"
        [summary]="whenSummary()"
      >
        <div class="disclosure-content">
          <p class="line">{{ 'rubricAuthoring.gradingPlan.when.always' | t }}</p>
          @if (support().applicability !== 'APPLICABLE' && support().reason) {
            <p class="line">
              {{ 'rubricAuthoring.criterion.reason' | t: { reason: support().reason } }}
            </p>
          }
          <p class="line">{{ 'rubricAuthoring.gradingPlan.when.order' | t: { order: order() } }}</p>
          @if (item().minimum !== null) {
            <p class="line">
              {{ 'rubricAuthoring.gradingPlan.when.minimum' | t: { value: item().minimum ?? 0 } }}
            </p>
          }
        </div>
      </generic-disclosure>

      <generic-disclosure
        flush
        [order]="3"
        [title]="'rubricAuthoring.plan.minimumTitle' | t"
        [summary]="minimumSummary()"
        [open]="item().minimum !== null"
      >
        <div class="disclosure-content">
          <div class="fields fields-row">
            <generic-input
              type="number"
              inputmode="decimal"
              unit="%"
              [label]="'rubricAuthoring.gradingPlan.item.minimum' | t"
              [hint]="'rubricAuthoring.gradingPlan.item.minimumHint' | t"
              [value]="item().minimum === null ? '' : '' + item().minimum"
              [disabled]="disabled()"
              [error]="firstIssue('minimum')"
              (valueChange)="itemChange.emit({ minimum: numberOf($event, null) })"
            />
          </div>
        </div>
      </generic-disclosure>

      <generic-disclosure
        flush
        [order]="4"
        [open]="firstIssue('priority') !== ''"
        [title]="'rubricAuthoring.gradingPlan.item.advanced' | t"
        [summary]="
          'rubricAuthoring.gradingPlan.item.advancedSummary'
            | t: { weight: item().weight, priority: item().priority }
        "
      >
        <div class="disclosure-content">
          <div class="fields fields-row">
            <generic-input
              type="number"
              inputmode="numeric"
              [label]="'rubricAuthoring.gradingPlan.item.priority' | t"
              [hint]="'rubricAuthoring.gradingPlan.item.priorityHint' | t"
              [value]="'' + item().priority"
              [disabled]="disabled()"
              [error]="firstIssue('priority')"
              (valueChange)="itemChange.emit({ priority: numberOf($event, 0) ?? 0 })"
            />
          </div>
        </div>
      </generic-disclosure>

      <ng-content select="[itemPrompt]" />
    </section>
  `,
  styleUrl: './grading-plan-item-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GradingPlanItemPanelComponent {
  private readonly i18n = inject(I18nPort);

  readonly item = input.required<GradingPlanItem>();
  /** Issues of this item, from the client checks and from the backend. */
  readonly issues = input<readonly PlanIssue[]>([]);
  /** Locks the panel while a save is in flight. */
  readonly disabled = input(false);
  /** The style checks the language offers and its usual ones (Style only). */
  readonly styleAvailable = input<readonly RubricStyleCheck[]>([]);
  readonly styleDefaults = input<readonly RubricStyleCheck[]>([]);
  /** The criterion of the catalog this item points to (catalog items only). */
  readonly criterion = input<CatalogCriterion | undefined>();
  /** Name of the catalog category of the criterion. */
  readonly category = input('');
  /** What the language of the challenge can do with the criterion. */
  readonly support = input<CriterionSupport>({ applicability: 'APPLICABLE', reason: '' });
  /** Place of the item when the plan is graded (1 is first). */
  readonly order = input(1);

  readonly itemChange = output<PlanItemChange>();
  readonly paramChange = output<PlanParamChange>();
  readonly remove = output<void>();
  /** The teacher chose another set of style criteria. */
  readonly styleChange = output<readonly RubricStyleCheck[]>();

  protected readonly numberOf = numberOf;

  readonly isAi = computed(() => this.item().source === 'NON_DETERMINISTIC');
  /** The item is one of the system dimensions, whose explanation the panel shows in full. */
  protected readonly isDimension = computed(() => this.item().refType === 'DIMENSION');
  /** Area of the dimension, for the explanation: the stored ref is the uppercase enum. */
  protected readonly dimensionArea = computed<RubricArea | null>(() => {
    const area = this.item().refId.toLowerCase();
    return RUBRIC_AREAS.includes(area as RubricArea) ? (area as RubricArea) : null;
  });
  readonly isStyle = computed(
    () => this.item().refType === 'DIMENSION' && this.item().refId === 'STYLE',
  );
  readonly styleChecks = computed<readonly RubricStyleCheck[]>(() => {
    const checks = this.item().configuration.params['styleChecks'];
    return Array.isArray(checks) ? (checks as RubricStyleCheck[]) : [];
  });
  /** Only an omitted list means the server applies the usual criteria of the language. */
  protected readonly styleShown = computed(() => {
    const params = this.item().configuration.params;
    return params['styleChecks'] === undefined ? this.styleDefaults() : this.styleChecks();
  });

  readonly name = computed(() => {
    this.i18n.lang();
    const item = this.item();
    if (item.refType === 'DIMENSION') {
      return this.i18n.t(`rubricAuthoring.dimensions.${item.refId.toLowerCase()}`);
    }
    return item.configuration.label || this.i18n.t('rubricAuthoring.plan.untitled');
  });

  /** The line under the name: what the dimension measures, or what the catalog says. */
  protected readonly description = computed(() => {
    this.i18n.lang();
    const item = this.item();
    if (item.refType === 'DIMENSION') {
      return this.i18n.t(`rubricAuthoring.dimensionHints.${item.refId.toLowerCase()}`);
    }
    return this.isAi() ? '' : (this.criterion()?.description ?? item.configuration.description);
  });

  protected readonly looksAtSummary = computed(() => {
    this.i18n.lang();
    return this.isStyle()
      ? this.i18n.t('rubricAuthoring.style.summary', {
          active: this.styleShown().length,
          total: this.styleAvailable().length,
        })
      : '';
  });

  protected readonly whenSummary = computed(() => {
    this.i18n.lang();
    return this.i18n.t(
      this.support().applicability === 'PARTIAL'
        ? 'rubricAuthoring.gradingPlan.when.partial'
        : 'rubricAuthoring.plan.always',
    );
  });

  protected readonly minimumSummary = computed(() => {
    this.i18n.lang();
    const minimum = this.item().minimum;
    return minimum === null
      ? this.i18n.t('rubricAuthoring.gradingPlan.item.noMinimum')
      : `${minimum} %`;
  });

  /** Current value of a catalog parameter, as the document carries it. */
  protected paramValue(paramId: string): CriterionParamValue | undefined {
    return this.item().configuration.params[paramKey(paramId)] as CriterionParamValue | undefined;
  }

  /** The first text of a field, or of the row as a whole when `field` is null. */
  protected firstIssue(field: string | null): string {
    const issue = this.issues().find(candidate =>
      field === null
        ? !FIELDS.includes(candidate.field ?? '') && !candidate.field?.startsWith('param:')
        : candidate.field === field,
    );
    return issue ? planIssueText(this.i18n, issue) : '';
  }
}
