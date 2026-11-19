import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/** One segment of the bar: what an evaluation added, in its own colour. */
export interface SegmentView {
  readonly id: string;
  readonly label: string;
  readonly width: number;
  readonly color: string;
  readonly pending: boolean;
  readonly failed: boolean;
  readonly title: string;
}

/** A segment with the label a screen reader says when it is a button. */
export interface BarSegmentView extends SegmentView {
  readonly ariaLabel: string;
}

/** Where the first evaluation under its minimum starts, with its text. */
export interface GateFlagView {
  readonly left: number;
  readonly text: string;
}

/**
 * The summary's bar for results without an XP breakdown: a segment per evaluation, as wide as
 * the points it added, with the pass mark on it. The summary computes every value; this only draws.
 */
@Component({
  selector: 'app-result-criteria-bar',
  templateUrl: './result-criteria-bar.component.html',
  styleUrl: './result-criteria-bar.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResultCriteriaBarComponent {
  readonly segments = input.required<readonly BarSegmentView[]>();
  readonly label = input('');
  /** Whether a segment is a button that opens its criterion. */
  readonly interactive = input(false);
  readonly selectedCriterionId = input<string | null>(null);
  readonly gateFlag = input<GateFlagView | null>(null);
  readonly thresholdLabel = input<string | null>(null);
  readonly thresholdPosition = input(0);
  readonly criterionSelected = output<string>();
}
