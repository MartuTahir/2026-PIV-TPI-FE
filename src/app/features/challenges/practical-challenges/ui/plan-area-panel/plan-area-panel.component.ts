import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericBadge, GenericButton, GenericDisclosure } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';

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
      <header class="head">
        <div class="id">
          <generic-badge size="sm" appearance="outline">
            {{ 'rubricAuthoring.plan.groupSystem' | t }}
          </generic-badge>
          <h2 class="name">{{ 'rubricAuthoring.dimensions.' + area() | t }}</h2>
          <p class="desc">
            {{
              (applicable()
                ? 'rubricAuthoring.dimensionHints.' + area()
                : 'rubricAuthoring.notApplicable'
              ) | t
            }}
          </p>
        </div>
        <app-rubric-weight-slider
          layout="stepper"
          [label]="'rubricAuthoring.dimensions.' + area() | t"
          [heading]="'rubricAuthoring.plan.weightLabel' | t"
          [description]="'rubricAuthoring.plan.relative' | t: { position: position() }"
          [downLabel]="
            'rubricAuthoring.plan.weightDown'
              | t: { name: 'rubricAuthoring.dimensions.' + area() | t }
          "
          [upLabel]="
            'rubricAuthoring.plan.weightUp'
              | t: { name: 'rubricAuthoring.dimensions.' + area() | t }
          "
          [value]="position()"
          [share]="share()"
          [valueText]="
            'rubricAuthoring.areas.shareLabel' | t: { position: position(), value: share() }
          "
          [disabled]="!applicable() || saving()"
          (valueChange)="weightChange.emit($event)"
        />
      </header>

      <generic-disclosure
        flush
        [order]="1"
        [title]="'rubricAuthoring.plan.looksAt' | t"
        [summary]="looksAtSummary()"
        [open]="true"
      >
        @switch (area()) {
          @case ('correctness') {
            <p class="line">{{ 'rubricAuthoring.dimensionHints.correctness' | t }}</p>
          }
          @case ('style') {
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
            <!-- Not wrapped in another disclosure: the panel has its own category disclosures. -->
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
          @default {
            <p class="line">
              {{ 'rubricAuthoring.dimensionHints.' + area() | t }}
            </p>
          }
        }
      </generic-disclosure>

      <generic-disclosure
        flush
        [order]="2"
        [title]="'rubricAuthoring.plan.whenTitle' | t"
        [summary]="
          (applicable() ? 'rubricAuthoring.plan.always' : 'rubricAuthoring.plan.never') | t
        "
      >
        <p class="line">
          {{
            (applicable() ? 'rubricAuthoring.plan.whenAlways' : 'rubricAuthoring.notApplicable') | t
          }}
        </p>
      </generic-disclosure>

      @if (area() === 'correctness') {
        <generic-disclosure
          flush
          [order]="3"
          [title]="'rubricAuthoring.plan.minimumTitle' | t"
          [summary]="('rubricAuthoring.threshold.label' | t) + ': ' + threshold()"
        >
          <p class="line">
            {{ 'rubricAuthoring.threshold.label' | t }}:
            <strong>{{ threshold() }}</strong>
          </p>
          <p class="line">{{ 'rubricAuthoring.plan.minimumNote' | t }}</p>
        </generic-disclosure>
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
  /** One line the closed "what it looks at" section keeps in view. */
  protected readonly looksAtSummary = computed(() => {
    this.i18n.lang();
    if (this.area() === 'style' && !this.styleWeightless()) {
      return this.i18n.t('rubricAuthoring.style.summary', {
        active: this.activeStyleCount(),
        total: this.totalStyleCount(),
      });
    }
    return this.area() === 'customCriteria' && this.applicable()
      ? this.i18n.t('rubricAuthoring.areas.criteriaCount', {
          active: this.activeCriteriaCount(),
          total: this.applicableCriteriaCount(),
        })
      : '';
  });
  private readonly i18n = inject(I18nPort);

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
