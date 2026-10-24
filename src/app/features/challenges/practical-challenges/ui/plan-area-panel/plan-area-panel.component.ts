import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericBadge, GenericButton, GenericDisclosure } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';

import {
  CriteriaCatalog,
  PendingPolicy,
  RubricArea,
} from '../../data-access/rubric-document.models';
import { CriterionDraft } from '../../data-access/rubric-draft';
import {
  CriterionChange,
  RubricCriteriaPanelComponent,
} from '../rubric-criteria-panel/rubric-criteria-panel.component';
import { CriterionIssueText } from '../rubric-criterion-row/rubric-criterion-row.component';
import { RubricWeightSliderComponent } from '../rubric-weight-slider/rubric-weight-slider.component';

/**
 * Panel of one area of the plan: its weight on a slider, plus what the area looks at. Purely
 * presentational: the editor owns the draft and hands down already derived values. An area the
 * language cannot weigh keeps its reason on screen and its controls disabled.
 */
@Component({
  selector: 'app-plan-area-panel',
  imports: [
    GenericBadge,
    GenericButton,
    GenericDisclosure,
    RubricCriteriaPanelComponent,
    RubricWeightSliderComponent,
    TPipe,
  ],
  template: `
    <section class="panel" [attr.aria-label]="'rubricAuthoring.dimensions.' + area() | t">
      <generic-badge size="sm" appearance="outline">
        {{ 'rubricAuthoring.plan.groupSystem' | t }}
      </generic-badge>
      <app-rubric-weight-slider
        [label]="'rubricAuthoring.dimensions.' + area() | t"
        [description]="
          (applicable()
            ? 'rubricAuthoring.dimensionHints.' + area()
            : 'rubricAuthoring.notApplicable'
          ) | t
        "
        [value]="position()"
        [share]="share()"
        [valueText]="
          'rubricAuthoring.areas.shareLabel' | t: { position: position(), value: share() }
        "
        [disabled]="!applicable() || saving()"
        (valueChange)="weightChange.emit($event)"
      />

      @switch (area()) {
        @case ('correctness') {
          <generic-disclosure [title]="'rubricAuthoring.plan.looksAt' | t" [open]="true">
            <p class="line">
              {{ 'rubricAuthoring.threshold.label' | t }}:
              <strong>{{ threshold() }}</strong>
            </p>
          </generic-disclosure>
        }
        @case ('style') {
          <generic-disclosure [title]="'rubricAuthoring.plan.looksAt' | t" [open]="true">
            <p class="line" [class.line-off]="styleWeightless()">
              @if (styleWeightless()) {
                {{ 'rubricAuthoring.style.weightless' | t }}
              } @else {
                {{
                  'rubricAuthoring.style.summary'
                    | t: { active: activeStyleCount(), total: totalStyleCount() }
                }}
              }
            </p>
            <generic-button
              type="button"
              variant="link"
              size="sm"
              [disabled]="styleWeightless()"
              (click)="styleOpen.emit()"
            >
              {{ 'rubricAuthoring.style.open' | t }}
            </generic-button>
          </generic-disclosure>
        }
        @case ('customCriteria') {
          @if (applicable()) {
            <p class="line">
              {{
                'rubricAuthoring.areas.criteriaCount'
                  | t: { active: activeCriteriaCount(), total: applicableCriteriaCount() }
              }}
            </p>
          }
          <!-- Not wrapped in a disclosure: the panel has its own category disclosures. -->
          @if (showCriteria()) {
            <app-rubric-criteria-panel
              [catalog]="catalog()"
              [language]="language()"
              [criteria]="criteria()"
              [pendingPolicy]="pendingPolicy()"
              [issuesByCriterion]="issuesByCriterion()"
              [policyError]="policyError()"
              [weightsOfTotal]="weightsOfTotal()"
              [blockPercent]="share()"
              [disabled]="saving() || !applicable()"
              (criterionChange)="criterionChange.emit($event)"
              (policyChange)="policyChange.emit($event)"
            />
          }
        }
      }
    </section>
  `,
  styleUrl: './plan-area-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlanAreaPanelComponent {
  readonly area = input.required<RubricArea>();
  /** Whether the language can weigh this area. */
  readonly applicable = input(true);
  /** Relative slider position, 0 to 100. */
  readonly position = input.required<number>();
  /** Percent of the final grade the area ends up as. */
  readonly share = input.required<number>();
  /** Locks the panel while a save is in flight. */
  readonly saving = input(false);
  /** Correctness threshold (read-only). */
  readonly threshold = input<string | number>('-');

  readonly styleWeightless = input(false);
  readonly activeStyleCount = input(0);
  readonly totalStyleCount = input(0);

  readonly activeCriteriaCount = input(0);
  readonly applicableCriteriaCount = input(0);
  readonly showCriteria = input(false);
  readonly catalog = input.required<CriteriaCatalog>();
  readonly language = input.required<string>();
  readonly criteria = input.required<Readonly<Record<string, CriterionDraft>>>();
  readonly pendingPolicy = input.required<PendingPolicy>();
  readonly issuesByCriterion = input<ReadonlyMap<string, readonly CriterionIssueText[]>>(new Map());
  readonly policyError = input('');
  readonly weightsOfTotal = input<Readonly<Record<string, number>>>({});

  readonly weightChange = output<number>();
  readonly styleOpen = output<void>();
  readonly criterionChange = output<CriterionChange>();
  readonly policyChange = output<PendingPolicy>();
}
