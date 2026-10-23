import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericGradeBadge, GenericStatusIcon, GenericTitle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';

import { BUGS_ITEM, InlineItemResult, InlineResult } from '../../data-access/inline-attempt.models';
import { SqlVerdictPanelComponent } from '../sql-verdict-panel/sql-verdict-panel.component';

/** A graded item of bug hunting or code completion, ready to show. */
interface ItemRow {
  readonly id: string;
  readonly correct: boolean;
  readonly key: string;
  /** Number of the blank, from 1; 0 for the bugs verdict. */
  readonly blank: number;
}

/**
 * Grade of a finished inline attempt, read from `inline/result`, for the
 * review of "Mis intentos": inline attempts have no engine correction, so this
 * is their result. An SQL attempt shows the verdict of each dataset; bug
 * hunting and code completion show one line per graded item. The blank number
 * is the position of the item among the blanks, as the result lists them in
 * the order of the code.
 */
@Component({
  selector: 'app-inline-result',
  imports: [GenericGradeBadge, GenericStatusIcon, GenericTitle, SqlVerdictPanelComponent, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (isSql()) {
      <app-sql-verdict-panel [items]="result().items" [quality]="result().quality" />
    } @else {
      <section class="result" aria-labelledby="inline-result-title">
        <generic-title id="inline-result-title" [level]="2">
          {{ 'inlineAttempt.result.title' | t }}
        </generic-title>
        @if (result().quality !== null) {
          <p class="grade">
            <generic-grade-badge [score]="result().quality ?? 0" />
            <span>
              {{ 'inlineAttempt.result.quality' | t: { quality: result().quality ?? 0 } }}
            </span>
          </p>
        }
        <ul class="items">
          @for (row of rows(); track row.id) {
            <li class="item">
              <generic-status-icon [tone]="row.correct ? 'success' : 'danger'" [size]="20" />
              <span>{{ row.key | t: { n: row.blank } }}</span>
            </li>
          }
        </ul>
      </section>
    }
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .result {
        display: grid;
        gap: var(--space-3);
      }

      .grade {
        display: flex;
        align-items: center;
        gap: var(--space-3);
        margin: 0;
      }

      .items {
        display: grid;
        gap: var(--space-2);
        margin: 0;
        padding: 0;
        list-style: none;
      }

      .item {
        display: flex;
        align-items: center;
        gap: var(--space-3);
      }
    `,
  ],
})
export class InlineResultComponent {
  /** The graded result of the attempt. */
  readonly result = input.required<InlineResult>();

  /** Whether the result is of an SQL attempt: its items carry feedback. */
  protected readonly isSql = computed(() =>
    this.result().items.some((item: InlineItemResult) => !!item.feedback),
  );

  protected readonly rows = computed<ItemRow[]>(() => {
    let blank = 0;
    return this.result().items.map(item => {
      const isBugs = item.itemId === BUGS_ITEM;
      if (!isBugs) blank += 1;
      const key = isBugs
        ? item.correct
          ? 'inlineAttempt.result.bugsFound'
          : 'inlineAttempt.result.bugsMissed'
        : item.correct
          ? 'inlineAttempt.result.blankRight'
          : 'inlineAttempt.result.blankWrong';
      return { id: item.itemId, correct: item.correct, key, blank: isBugs ? 0 : blank };
    });
  });
}
