import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericProgress } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';

import { DimensionRow } from '../../data-access/attempt-feedback.rules';

interface DimensionView {
  row: DimensionRow;
  /** Null when the engine did not grade the dimension. */
  score: number | null;
  scoreText: string | null;
  weightText: string | null;
  contributionText: string | null;
  stateKey: string | null;
}

/**
 * Breakdown of the technical quality by dimension: partial score, the weight it was graded
 * with and what it adds to the quality. Every figure comes from the engine as is.
 */
@Component({
  selector: 'app-dimension-breakdown',
  imports: [GenericProgress, TPipe],
  templateUrl: './dimension-breakdown.component.html',
  styleUrl: './dimension-breakdown.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DimensionBreakdownComponent {
  private readonly i18n = inject(I18nPort);

  readonly rows = input.required<readonly DimensionRow[]>();
  readonly showWeightDetails = input(true);

  readonly views = computed<DimensionView[]>(() => {
    this.i18n.lang();
    const number = new Intl.NumberFormat(this.i18n.locale(), { maximumFractionDigits: 1 });
    return this.rows().map(row => ({
      row,
      score: row.state === 'COMPLETED' ? row.subScore : null,
      scoreText:
        row.state === 'COMPLETED' && row.subScore !== null ? number.format(row.subScore) : null,
      weightText: row.weight === null ? null : `${number.format(row.weight)} %`,
      contributionText: row.contribution === null ? null : number.format(row.contribution),
      stateKey: row.state === 'COMPLETED' ? null : `practicalReview.dimensionState.${row.state}`,
    }));
  });
}
