import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericCallout } from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../../core/format';
import { TPipe } from '../../../../../core/i18n';
import { CountedAttemptView } from '../../data-access/attempt-feedback.rules';

/**
 * Which attempt counts for the roadmap node of the reviewed attempt, as Motor resolves it by the
 * challenge rule (BEST, LAST or FIRST_PASSED), with the counted score. The attempts left stay in
 * the page's own attempt budget line.
 *
 * It renders nothing while no attempt counts yet, so it never guesses. When another attempt
 * counts, it links to that attempt's own review. It lives apart from the grade metrics so it
 * does not change their layout.
 */
@Component({
  selector: 'app-counted-attempt-card',
  imports: [GenericCallout, RouterLink, TPipe],
  template: `
    @if (counted(); as view) {
      <generic-callout
        tone="info"
        data-testid="counted-attempt"
        [title]="
          (view.isThisAttempt
            ? 'practicalReview.countedAttempt.thisOne'
            : 'practicalReview.countedAttempt.another'
          ) | t
        "
      >
        @if (ruleKey(); as key) {
          <p data-testid="counted-attempt-rule">{{ key | t }}</p>
        }
        @if (score(); as value) {
          <p data-testid="counted-attempt-score">
            {{ 'practicalReview.countedAttempt.score' | t: { score: value } }}
          </p>
        }
        @if (view.otherAttemptId; as other) {
          <a data-testid="counted-attempt-link" [routerLink]="['/attempts', other, 'review']">
            {{ 'practicalReview.countedAttempt.open' | t }}
          </a>
        }
      </generic-callout>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CountedAttemptCardComponent {
  private readonly regional = inject(RegionalFormatService);

  /** Motor's counted attempt of the node, already read for the reviewed attempt. */
  readonly counted = input<CountedAttemptView | null>(null);

  readonly ruleKey = computed(() => {
    const rule = this.counted()?.rule;
    return rule ? `practicalReview.countedAttempt.rules.${rule}` : null;
  });

  readonly score = computed(() => {
    const value = this.counted()?.countedScore;
    return value === null || value === undefined ? null : this.regional.number(value, '1.0-2');
  });
}
