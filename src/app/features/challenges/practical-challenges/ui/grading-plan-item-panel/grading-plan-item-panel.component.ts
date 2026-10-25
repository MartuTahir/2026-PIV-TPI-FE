import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericDisclosure,
  GenericIcon,
  GenericIconButton,
  GenericInput,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';

import { PlanIssue } from '../../data-access/grading-plan-draft';
import { planIssueText } from '../../data-access/grading-plan-issue-text';
import { GradingPlanItem } from '../../data-access/grading-plan.models';
import { RubricWeightSliderComponent } from '../rubric-weight-slider/rubric-weight-slider.component';

/** What the panel can change of an item; `null` in `minimum` clears it. */
export interface PlanItemChange {
  readonly weight?: number;
  readonly minimum?: number | null;
  readonly priority?: number;
  readonly label?: string;
  readonly description?: string;
}

/** Reads the text of a number field; blank is `fallback`, anything else that is not a number NaN. */
const numberOf = (text: string, fallback: number | null): number | null =>
  text.trim() === '' ? fallback : Number(text);

/**
 * Panel of one item of the grading plan: its weight on a stepper, what it looks at and the
 * settings that apply to it (exact weight, minimum to pass, priority). AI items also edit their
 * public label and description. Presentational: the tab owns the plan and projects the prompt
 * review of an AI item that waits for approval.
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
    GenericTextarea,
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
          @if (!isAi() && item().configuration.description) {
            <p class="desc">{{ item().configuration.description }}</p>
          } @else if (item().refType === 'DIMENSION') {
            <p class="desc">{{ 'rubricAuthoring.dimensionHints.' + dimensionKey() | t }}</p>
          }
        </div>
        <div class="controls">
          <app-rubric-weight-slider
            layout="stepper"
            [label]="name()"
            [heading]="'rubricAuthoring.plan.weightLabel' | t"
            [description]="'rubricAuthoring.gradingPlan.item.absolute' | t"
            [downLabel]="'rubricAuthoring.plan.weightDown' | t: { name: name() }"
            [upLabel]="'rubricAuthoring.plan.weightUp' | t: { name: name() }"
            [value]="item().weight"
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

      <generic-disclosure
        flush
        [order]="1"
        [title]="'rubricAuthoring.plan.looksAt' | t"
        [summary]="looksAtSummary()"
        [open]="true"
      >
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
          <p class="line">
            {{
              'rubricAuthoring.style.summary'
                | t: { active: styleChecks().length, total: styleTotal() }
            }}
          </p>
          <generic-button
            type="button"
            variant="link"
            size="sm"
            [disabled]="disabled()"
            (click)="styleOpen.emit()"
          >
            {{ 'rubricAuthoring.style.open' | t }}
          </generic-button>
        } @else if (paramEntries().length > 0) {
          <dl class="params">
            @for (param of paramEntries(); track param[0]) {
              <dt>{{ param[0] }}</dt>
              <dd>{{ param[1] }}</dd>
            }
          </dl>
        } @else {
          <p class="line">
            {{
              (item().refType === 'DIMENSION'
                ? 'rubricAuthoring.dimensionHints.' + dimensionKey()
                : 'rubricAuthoring.gradingPlan.item.noParams'
              ) | t
            }}
          </p>
        }
      </generic-disclosure>

      <generic-disclosure
        flush
        [order]="2"
        [title]="'rubricAuthoring.plan.minimumTitle' | t"
        [summary]="minimumSummary()"
        [open]="item().minimum !== null"
      >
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
      </generic-disclosure>

      <generic-disclosure
        flush
        [order]="3"
        [open]="firstIssue('priority') !== ''"
        [title]="'rubricAuthoring.gradingPlan.item.advanced' | t"
        [summary]="
          'rubricAuthoring.gradingPlan.item.advancedSummary'
            | t: { weight: item().weight, priority: item().priority }
        "
      >
        <div class="fields fields-row">
          <generic-input
            type="number"
            inputmode="decimal"
            unit="%"
            [label]="'rubricAuthoring.gradingPlan.item.weightExact' | t"
            [hint]="'rubricAuthoring.gradingPlan.item.weightHint' | t"
            [value]="'' + item().weight"
            [disabled]="disabled()"
            [error]="firstIssue('weight')"
            (valueChange)="itemChange.emit({ weight: numberOf($event, 0) ?? 0 })"
          />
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
      </generic-disclosure>

      <ng-content select="[itemPrompt]" />

      <footer class="foot">
        @if (firstIssue(null); as other) {
          <p class="issue">{{ other }}</p>
        }
      </footer>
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
  /** Style checks the plan applies and how many the language offers (Style only). */
  readonly styleTotal = input(0);

  readonly itemChange = output<PlanItemChange>();
  readonly remove = output<void>();
  readonly styleOpen = output<void>();

  protected readonly numberOf = numberOf;

  readonly isAi = computed(() => this.item().source === 'NON_DETERMINISTIC');
  readonly isStyle = computed(
    () => this.item().refType === 'DIMENSION' && this.item().refId === 'STYLE',
  );
  protected readonly dimensionKey = computed(() => this.item().refId.toLowerCase());
  readonly styleChecks = computed<readonly string[]>(() => {
    const checks = this.item().configuration.params['styleChecks'];
    return Array.isArray(checks) ? (checks as string[]) : [];
  });
  /** Parameters the server filled for a catalog criterion, shown as they are. */
  protected readonly paramEntries = computed(() =>
    Object.entries(this.item().configuration.params).map(
      ([key, value]) => [key, Array.isArray(value) ? value.join(', ') : String(value)] as const,
    ),
  );

  readonly name = computed(() => {
    this.i18n.lang();
    const item = this.item();
    if (item.refType === 'DIMENSION') {
      return this.i18n.t(`rubricAuthoring.dimensions.${item.refId.toLowerCase()}`);
    }
    return item.configuration.label || this.i18n.t('rubricAuthoring.plan.untitled');
  });

  protected readonly looksAtSummary = computed(() => {
    this.i18n.lang();
    return this.isStyle()
      ? this.i18n.t('rubricAuthoring.style.summary', {
          active: this.styleChecks().length,
          total: this.styleTotal(),
        })
      : '';
  });

  protected readonly minimumSummary = computed(() => {
    this.i18n.lang();
    const minimum = this.item().minimum;
    return minimum === null
      ? this.i18n.t('rubricAuthoring.gradingPlan.item.noMinimum')
      : `${minimum} %`;
  });

  /** The first text of a field, or of the row as a whole when `field` is null. */
  protected firstIssue(field: string | null): string {
    const issue = this.issues().find(candidate =>
      field === null ? !FIELDS.includes(candidate.field ?? '') : candidate.field === field,
    );
    return issue ? planIssueText(this.i18n, issue) : '';
  }
}

/** Fields the panel shows an error for next to their own control. */
const FIELDS: readonly string[] = ['weight', 'minimum', 'priority', 'label', 'description'];
