import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { GenericBadge, GenericIcon } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';

import {
  DraftQuestion,
  GENERATED_QUESTION_TYPE_LABELS,
} from '../../data-access/question-generator.models';
import { sumPoints } from '../../data-access/draft-review.rules';
import { TYPED_BLANK_PATTERN } from '../../data-access/theory-bank.models';

/**
 * The answer of a generated question of the types that use the course material (matching,
 * ordering, missing word, numeric and cloze), as the professor reviews it. The right answer is
 * always marked with text, never only by style. Everything the model wrote is shown as text.
 * Presentational: the card decides when to show it.
 */
@Component({
  selector: 'app-draft-answer-view',
  imports: [GenericBadge, GenericIcon, NgTemplateOutlet, TPipe],
  template: `
    <!-- The text of the question, with each gap as a numbered mark. -->
    <ng-template #passage let-text>
      <section class="panel">
        <h4 class="eyebrow">{{ 'theoretical.draftQuestion.textLabel' | t }}</h4>
        <p class="passage">
          @for (part of partsOf(text); track $index; let number = $index; let last = $last) {
            <span>{{ part }}</span>
            @if (!last) {
              <span class="gap-mark">
                <span class="visually-hidden">
                  {{ 'theoretical.draftQuestion.gap' | t: { number: number + 1 } }}
                </span>
                <span aria-hidden="true">{{ number + 1 }}</span>
              </span>
            }
          }
        </p>
      </section>
    </ng-template>

    <!-- The options of a gap, the right one marked with its text and not only with its color. -->
    <ng-template #choices let-options let-correct="correct">
      <ul class="choices">
        @for (option of options; track $index) {
          <li class="choice" [class.correct]="$index === correct">
            <span class="choice-text">{{ option }}</span>
            @if ($index === correct) {
              <generic-badge tone="success" appearance="soft" size="sm">
                {{ 'theoretical.draftQuestion.correctBadge' | t }}
              </generic-badge>
            }
          </li>
        }
      </ul>
    </ng-template>

    @let q = question();
    @switch (q.type) {
      @case ('MATCHING') {
        @if (q.pairs?.length) {
          <h4 class="eyebrow">{{ 'theoretical.draftQuestion.pairsLabel' | t }}</h4>
          <ul class="rows">
            @for (pair of q.pairs; track $index) {
              <li class="pair">
                <span class="pair-left">{{ pair.left }}</span>
                <generic-icon
                  class="pair-arrow"
                  name="arrow-right"
                  [size]="16"
                  aria-hidden="true"
                />
                <span class="visually-hidden">{{ 'theoretical.draftQuestion.pairWith' | t }}</span>
                <span class="pair-right">{{ pair.right }}</span>
              </li>
            }
          </ul>
        }
      }
      @case ('ORDERING') {
        @if (q.orderedItems?.length) {
          <h4 class="eyebrow">{{ 'theoretical.draftQuestion.orderLabel' | t }}</h4>
          <ol class="rows steps">
            @for (item of q.orderedItems; track $index) {
              <li class="step">{{ item }}</li>
            }
          </ol>
        }
      }
      @case ('MISSING_WORD') {
        @if (q.text) {
          <ng-container
            [ngTemplateOutlet]="passage"
            [ngTemplateOutletContext]="{ $implicit: q.text }"
          />
        }
        <ol class="gaps">
          @for (gap of q.gaps ?? []; track $index; let number = $index) {
            <li class="panel">
              <h4 class="gap-title">
                {{ 'theoretical.draftQuestion.gap' | t: { number: number + 1 } }}
              </h4>
              <ng-container
                [ngTemplateOutlet]="choices"
                [ngTemplateOutletContext]="{ $implicit: gap.options, correct: gap.correctIndex }"
              />
            </li>
          }
        </ol>
      }
      @case ('NUMERIC') {
        @if (q.expectedValue !== undefined) {
          <div class="panel stat">
            <div class="stat-main">
              <span class="stat-label">
                {{ 'theoretical.draftQuestion.expectedValueLabel' | t }}
              </span>
              <strong class="stat-value">{{ q.expectedValue }}</strong>
            </div>
            <generic-badge tone="neutral" appearance="soft" size="sm">
              @if (q.tolerance) {
                {{ 'theoretical.draftQuestion.toleranceLabel' | t: { value: q.tolerance } }}
              } @else {
                {{ 'theoretical.draftQuestion.exact' | t }}
              }
            </generic-badge>
          </div>
        }
      }
      @case ('CLOZE') {
        @if (q.text) {
          <ng-container
            [ngTemplateOutlet]="passage"
            [ngTemplateOutletContext]="{ $implicit: q.text }"
          />
        }
        <ol class="gaps">
          @for (blank of q.blanks ?? []; track $index; let number = $index) {
            <li class="panel">
              <div class="gap-head">
                <h4 class="gap-title">
                  {{ 'theoretical.draftQuestion.gap' | t: { number: number + 1 } }}
                </h4>
                <span class="gap-meta">
                  {{
                    'theoretical.draftQuestion.blankSummary'
                      | t: { type: (typeLabels[blank.type] | t), points: blank.points }
                  }}
                </span>
              </div>
              @switch (blank.type) {
                @case ('MULTIPLE_CHOICE') {
                  <ng-container
                    [ngTemplateOutlet]="choices"
                    [ngTemplateOutletContext]="{
                      $implicit: blank.options ?? [],
                      correct: blank.correctOptionIndex,
                    }"
                  />
                }
                @case ('SHORT_ANSWER') {
                  <p class="answer">
                    <span class="stat-label">{{ 'theoretical.draftQuestion.expected' | t }}</span>
                    <strong>{{ blank.expectedAnswer }}</strong>
                  </p>
                }
                @case ('NUMERIC') {
                  <p class="answer">
                    <span class="stat-label">
                      {{ 'theoretical.draftQuestion.expectedValueLabel' | t }}
                    </span>
                    <strong>{{ blank.expectedValue }}</strong>
                    @if (blank.tolerance) {
                      <generic-badge tone="neutral" appearance="soft" size="sm">
                        {{
                          'theoretical.draftQuestion.toleranceLabel' | t: { value: blank.tolerance }
                        }}
                      </generic-badge>
                    }
                  </p>
                }
              }
            </li>
          }
        </ol>
        @if (q.blanks?.length) {
          <p class="total">{{ 'theoretical.draftQuestion.total' | t: { total: totalOf(q) } }}</p>
        }
      }
    }
  `,
  styles: [
    `
      :host {
        display: grid;
        gap: var(--space-2);
        min-width: 0;
        color: var(--tpi-text);
      }

      p,
      h4 {
        margin: 0;
      }

      .eyebrow,
      .stat-label,
      .gap-meta {
        font-size: var(--fs-small);
        font-weight: 400;
        color: var(--tpi-text-secondary);
      }

      .eyebrow {
        font-weight: 600;
      }

      /* The same surface as the options and the guide of the other types of question. */
      .panel,
      .pair,
      .step {
        padding: var(--space-2) var(--space-3);
        border: 1px solid var(--tpi-border);
        border-radius: var(--radius-control);
        background: var(--tpi-bg);
      }

      .panel {
        display: grid;
        gap: var(--space-2);
        min-width: 0;
      }

      .rows,
      .gaps,
      .choices {
        display: grid;
        gap: var(--space-2);
        margin: 0;
        padding: 0;
        list-style: none;
      }

      /* Both columns keep their place from row to row, so the pairs read as one table. */
      .pair {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
        align-items: center;
        gap: var(--space-3);
      }

      .pair-left,
      .pair-right,
      .step,
      .choice-text,
      .passage {
        overflow-wrap: anywhere;
      }

      .pair-left {
        font-weight: 600;
      }

      .pair-arrow {
        color: var(--tpi-text-secondary);
      }

      /* The number comes from the list: the order is said once, and stays a real ordered list. */
      .steps {
        counter-reset: step;
      }

      .step {
        display: flex;
        align-items: baseline;
        gap: var(--space-3);
        counter-increment: step;
      }

      .step::before {
        content: counter(step);
        flex: none;
        font-weight: 600;
        color: var(--tpi-primary);
      }

      .passage {
        line-height: 1.9;
        white-space: pre-wrap;
      }

      .gap-mark {
        display: inline-block;
        min-width: 2.5em;
        margin-inline: var(--space-1);
        border-block-end: 2px solid var(--tpi-primary);
        font-size: var(--fs-small);
        font-weight: 600;
        line-height: 1.4;
        color: var(--tpi-primary);
        text-align: center;
      }

      .gap-title {
        font-size: var(--fs-small);
        font-weight: 600;
      }

      .gap-head {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        justify-content: space-between;
        gap: var(--space-1) var(--space-3);
      }

      .choices {
        grid-template-columns: repeat(auto-fit, minmax(min(11rem, 100%), 1fr));
      }

      .choice {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-2);
        padding: var(--space-1) var(--space-2);
        border: 1px solid var(--tpi-border);
        border-radius: var(--radius-control);
      }

      .choice.correct {
        border-color: var(--tpi-success);
        background: color-mix(in srgb, var(--tpi-success) 12%, transparent);
        font-weight: 600;
      }

      .choice-text {
        min-width: 0;
      }

      .stat {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-2) var(--space-4);
      }

      .stat-main {
        display: grid;
        gap: var(--space-1);
      }

      .stat-value {
        font-size: var(--fs-h3);
        line-height: 1.2;
      }

      .answer {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-1) var(--space-2);
      }

      .total {
        font-weight: 600;
        text-align: end;
      }

      .visually-hidden {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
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

  /** The stretches of a text around its gaps, read with the pattern of the editor. */
  protected partsOf(text: string): string[] {
    return text.split(TYPED_BLANK_PATTERN);
  }
}
