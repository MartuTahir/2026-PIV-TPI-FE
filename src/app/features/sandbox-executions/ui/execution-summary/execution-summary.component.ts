import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericDisclosure,
  GenericSkeleton,
  GenericStat,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../core/format';
import { TPipe } from '../../../../core/i18n';
import { ChallengeStatistics } from '../../../../core/models/sandbox-execution.model';

/** What the summary has to show: figures, or the reason why it cannot. */
export type SummaryState = 'loading' | 'ready' | 'unavailable' | 'forbidden' | 'error';

/**
 * Figures of the challenge on top of the table: graded submissions, the approval rate over the
 * graded ones and the most failed tests, with the window of results they cover. A failure here never
 * hides the table below it, so each state is a small message and not a page error.
 */
@Component({
  selector: 'app-execution-summary',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericDisclosure,
    GenericSkeleton,
    GenericStat,
    GenericTitle,
    TPipe,
  ],
  templateUrl: './execution-summary.component.html',
  styleUrl: './execution-summary.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExecutionSummaryComponent {
  private readonly format = inject(RegionalFormatService);

  readonly state = input.required<SummaryState>();
  readonly statistics = input<ChallengeStatistics | null>(null);

  readonly retry = output<void>();

  /** `—` while nothing is graded: a rate over zero graded submissions does not exist. */
  protected readonly approval = computed(() => {
    const rate = this.statistics()?.approvalRate ?? null;
    return rate === null ? '—' : `${this.format.number(rate * 100, '1.0-1')} %`;
  });

  /** The window is full once the results scanned reach it; before that, all of them are counted. */
  protected readonly windowIsFull = computed(() => {
    const statistics = this.statistics();
    return statistics !== null && statistics.resultsScanned >= statistics.resultsWindow;
  });
}
