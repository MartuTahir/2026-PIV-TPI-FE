import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { TPipe } from '../../../../../core/i18n';

import {
  DraftQuestion,
  GENERATED_QUESTION_TYPE_LABELS,
} from '../../data-access/question-generator.models';
import { sumPoints } from '../../data-access/draft-review.rules';

/**
 * The answer of a generated question of the types that use the course material (matching,
 * ordering, missing word, numeric and cloze), as the professor reviews it. The right answer is
 * always marked with text, never only by style. Everything the model wrote is shown as text.
 * Presentational: the card decides when to show it.
 */
@Component({
  selector: 'app-draft-answer-view',
  imports: [TPipe],
  template: `
    @let q = question();
    @switch (q.type) {
      @case ('MATCHING') {
        @if (q.pairs?.length) {
          <p class="label">{{ 'theoretical.draftQuestion.pairsLabel' | t }}</p>
          <ul class="list">
            @for (pair of q.pairs; track $index) {
              <li>
                {{ 'theoretical.draftQuestion.pair' | t: { left: pair.left, right: pair.right } }}
              </li>
            }
          </ul>
        }
      }
      @case ('ORDERING') {
        @if (q.orderedItems?.length) {
          <p class="label">{{ 'theoretical.draftQuestion.orderLabel' | t }}</p>
          <ol class="list">
            @for (item of q.orderedItems; track $index) {
              <li>{{ item }}</li>
            }
          </ol>
        }
      }
      @case ('MISSING_WORD') {
        @if (q.text) {
          <p class="text">
            {{ 'theoretical.draftQuestion.textLabel' | t }}
            <span>{{ q.text }}</span>
          </p>
        }
        <ol class="gaps">
          @for (gap of q.gaps ?? []; track $index; let number = $index) {
            <li>
              <span class="label">
                {{ 'theoretical.draftQuestion.gap' | t: { number: number + 1 } }}
              </span>
              <ul class="options">
                @for (option of gap.options; track $index) {
                  <li [class.correct]="$index === gap.correctIndex">
                    {{ option }}
                    @if ($index === gap.correctIndex) {
                      <strong>{{ 'theoretical.draftQuestion.correct' | t }}</strong>
                    }
                  </li>
                }
              </ul>
            </li>
          }
        </ol>
      }
      @case ('NUMERIC') {
        @if (q.expectedValue !== undefined) {
          <p>
            {{ 'theoretical.draftQuestion.expectedValueLabel' | t }}
            <strong>{{ q.expectedValue }}</strong>
          </p>
          <p>
            @if (q.tolerance) {
              {{ 'theoretical.draftQuestion.toleranceLabel' | t: { value: q.tolerance } }}
            } @else {
              {{ 'theoretical.draftQuestion.exact' | t }}
            }
          </p>
        }
      }
      @case ('CLOZE') {
        @if (q.text) {
          <p class="text">
            {{ 'theoretical.draftQuestion.textLabel' | t }}
            <span>{{ q.text }}</span>
          </p>
        }
        <ol class="gaps">
          @for (blank of q.blanks ?? []; track $index; let number = $index) {
            <li>
              <span class="label">
                {{ 'theoretical.draftQuestion.gap' | t: { number: number + 1 } }}
              </span>
              {{
                'theoretical.draftQuestion.blankSummary'
                  | t: { type: (typeLabels[blank.type] | t), points: blank.points }
              }}
              @switch (blank.type) {
                @case ('MULTIPLE_CHOICE') {
                  <ul class="options">
                    @for (option of blank.options ?? []; track $index) {
                      <li [class.correct]="$index === blank.correctOptionIndex">
                        {{ option }}
                        @if ($index === blank.correctOptionIndex) {
                          <strong>{{ 'theoretical.draftQuestion.correct' | t }}</strong>
                        }
                      </li>
                    }
                  </ul>
                }
                @case ('SHORT_ANSWER') {
                  <p>
                    {{ 'theoretical.draftQuestion.expected' | t }}
                    <strong>{{ blank.expectedAnswer }}</strong>
                  </p>
                }
                @case ('NUMERIC') {
                  <p>
                    {{ 'theoretical.draftQuestion.expectedValueLabel' | t }}
                    <strong>{{ blank.expectedValue }}</strong>
                    @if (blank.tolerance) {
                      ·
                      {{
                        'theoretical.draftQuestion.toleranceLabel' | t: { value: blank.tolerance }
                      }}
                    }
                  </p>
                }
              }
            </li>
          }
        </ol>
        @if (q.blanks?.length) {
          <p>{{ 'theoretical.draftQuestion.total' | t: { total: totalOf(q) } }}</p>
        }
      }
    }
  `,
  styles: [
    `
      :host {
        display: grid;
        gap: var(--space-2);
      }

      p {
        margin: 0;
      }

      .text span {
        white-space: pre-wrap;
      }

      .label {
        font-weight: 600;
      }

      .list,
      .options {
        display: grid;
        gap: var(--space-1);
        margin: 0;
        padding-inline-start: 1.5rem;
      }

      /* Each gap says its number in its label, so the list does not number them again. */
      .gaps {
        display: grid;
        gap: var(--space-2);
        margin: 0;
        padding: 0;
        list-style: none;
      }

      .options .correct {
        font-weight: 600;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DraftAnswerViewComponent {
  /** A question of one of the types that use the course material. */
  readonly question = input.required<DraftQuestion>();

  protected readonly typeLabels = GENERATED_QUESTION_TYPE_LABELS;

  protected totalOf(question: DraftQuestion): number {
    return sumPoints((question.blanks ?? []).map(blank => blank.points));
  }
}
