import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { TPipe } from '../../../../../core/i18n';

/** Share of the final grade one area takes. */
export interface SplitPart {
  readonly key: string;
  readonly label: string;
  /** Percent of the final grade, 0 to 100. */
  readonly value: number;
}

/**
 * Summary of how the grade is split between the areas: one bar whose segments are as wide as the
 * share of each area, and a legend that names every share with its number, so nothing depends on
 * telling the segments apart by color.
 */
@Component({
  selector: 'app-rubric-split-summary',
  imports: [TPipe],
  template: `
    <section class="split" aria-labelledby="rubric-split-title">
      <header class="split-head">
        <h3 id="rubric-split-title">{{ 'rubricAuthoring.summary.title' | t }}</h3>
        <span class="split-total">{{ 'rubricAuthoring.summary.total' | t }}</span>
      </header>
      <div class="split-bar" role="img" [attr.aria-label]="'rubricAuthoring.summary.barLabel' | t">
        @for (part of parts(); track part.key; let index = $index) {
          @if (part.value > 0) {
            <span
              class="split-segment"
              [style.flex-grow]="part.value"
              [attr.data-tone]="index"
            ></span>
          }
        }
      </div>
      <ul class="split-legend">
        @for (part of parts(); track part.key; let index = $index) {
          <li [class.split-legend-zero]="part.value === 0">
            <span class="split-swatch" aria-hidden="true" [attr.data-tone]="index"></span>
            {{ part.label }}
            <strong>{{ part.value }}%</strong>
          </li>
        }
      </ul>
    </section>
  `,
  styleUrl: './rubric-split-summary.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RubricSplitSummaryComponent {
  /** Every area with the share of the grade it takes. */
  readonly parts = input.required<readonly SplitPart[]>();
}
