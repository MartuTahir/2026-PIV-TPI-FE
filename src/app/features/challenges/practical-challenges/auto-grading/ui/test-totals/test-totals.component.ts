import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericButton, GenericCallout, GenericStatusIcon, GenericTooltip } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../../../core/i18n';
import { TPipe } from '../../../../../../core/i18n/t.pipe';
import { TestCard } from '../../data-access/cards/test-card.model';
import {
  computeTotals,
  MAX_SPLIT_CARDS,
  splitEvenly,
  totalsLimitErrors,
  totalsStatus,
} from '../../data-access/totals/grading-totals';

/**
 * Presentational header of the tests section (HU-8.3-T7): counters, points status, Sandbox caps,
 * the overlaps indicator and the even split button. It only reads the cards and emits the split.
 */
@Component({
  selector: 'app-test-totals',
  standalone: true,
  imports: [GenericButton, GenericCallout, GenericStatusIcon, GenericTooltip, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './test-totals.component.html',
  styleUrl: './test-totals.component.css',
})
export class TestTotalsComponent {
  private readonly i18n = inject(I18nPort);

  readonly cards = input<readonly TestCard[]>([]);

  /** Points of each card in order, computed by {@link splitEvenly}. */
  readonly split = output<number[]>();

  readonly totals = computed(() => computeTotals(this.cards()));
  readonly status = computed(() => totalsStatus(this.totals().points));
  /** Same glyph and colour the callouts use, so the status reads the same in every appearance. */
  readonly statusTone = computed<'success' | 'warning' | 'danger'>(() => {
    const { kind } = this.status();
    return kind === 'complete' ? 'success' : kind === 'over' ? 'danger' : 'warning';
  });
  readonly limitErrors = computed(() => totalsLimitErrors(this.totals()));
  readonly splitPoints = computed(() => splitEvenly(this.cards().length));

  readonly summary = computed(() => {
    this.i18n.lang();
    const { tests, methods, points } = this.totals();
    const { kind, amount } = this.status();
    return this.i18n.t('autoGrading.totals.summary', {
      n: tests,
      m: methods,
      p: points,
      status: this.i18n.t(`autoGrading.totals.${kind}`, { n: amount }),
    });
  });

  /** Why the split button is disabled, or an empty string when it is enabled. */
  readonly splitDisabledReason = computed(() => {
    this.i18n.lang();
    const count = this.cards().length;
    if (count === 0) {
      return this.i18n.t('autoGrading.totals.splitNoCards');
    }
    return count > MAX_SPLIT_CARDS ? this.i18n.t('autoGrading.totals.splitTooMany') : '';
  });

  /** Emits the even split; does nothing while the split is not possible. */
  onSplit(): void {
    const points = this.splitPoints();
    if (points !== null) {
      this.split.emit(points);
    }
  }
}
