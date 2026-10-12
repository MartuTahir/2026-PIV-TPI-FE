import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericInput } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';

/** One chosen question, as the points step lists it. */
export interface QuizPointsRow {
  key: string;
  /** 1-based position of the question in the quiz. */
  position: number;
  statement: string;
  typeLabel: string;
  /** Points as the professor typed them. */
  points: string;
  /** Problem of the points typed; empty when they are fine. */
  error: string;
}

/**
 * Third step of the quiz composition: the points of each chosen question, in the order of the
 * quiz. Presentational: the container validates the points and owns the total.
 */
@Component({
  selector: 'app-quiz-points-step',
  imports: [GenericInput, TPipe],
  template: `
    <section class="points-section" aria-labelledby="quiz-points-title">
      <div>
        <h2 id="quiz-points-title">{{ 'myQuiz.points.title' | t }}</h2>
        <p>{{ 'myQuiz.points.description' | t }}</p>
      </div>
      <ol class="points-list">
        @for (row of rows(); track row.key; let index = $index) {
          <li class="points-row">
            <span class="points-number" aria-hidden="true">{{ row.position }}</span>
            <div class="points-question">
              <span class="points-statement">{{ row.statement }}</span>
              <span class="points-type">{{ row.typeLabel }}</span>
            </div>
            <generic-input
              class="points-input"
              type="text"
              inputmode="decimal"
              [label]="'myQuiz.points.fieldLabel' | t: { position: row.position }"
              [placeholder]="'myQuiz.questions.pointsPlaceholder' | t"
              [value]="row.points"
              [error]="row.error"
              (valueChange)="pointsChange.emit({ index, value: $event })"
            />
          </li>
        }
      </ol>
    </section>
  `,
  styles: `
    .points-section {
      display: grid;
      gap: 1rem;
    }

    .points-section h2 {
      margin: 0 0 0.25rem;
      font-size: 1.125rem;
    }

    .points-section p {
      margin: 0;
      color: var(--tpi-text-secondary);
    }

    .points-list {
      display: grid;
      gap: 0.5rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .points-row {
      display: grid;
      grid-template-columns: 2.5rem minmax(0, 1fr) 10rem;
      gap: 1rem;
      align-items: center;
      padding: 0.75rem 1rem;
      border: 1px solid var(--tpi-border);
      border-radius: var(--tpi-radius-md);
      background: var(--tpi-surface);
    }

    .points-number {
      display: grid;
      place-items: center;
      width: 2.5rem;
      aspect-ratio: 1;
      border-radius: var(--tpi-radius-md);
      background: var(--tpi-bg);
      color: var(--tpi-primary);
      font-weight: 800;
      font-variant-numeric: tabular-nums;
    }

    .points-question {
      display: grid;
      gap: 0.25rem;
      min-width: 0;
    }

    .points-statement {
      overflow-wrap: anywhere;
      font-weight: 600;
    }

    .points-type {
      color: var(--tpi-text-secondary);
      font-size: 0.825rem;
    }

    @media (width <= 44rem) {
      .points-row {
        grid-template-columns: 2.5rem minmax(0, 1fr);
      }

      .points-input {
        grid-column: 2;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuizPointsStepComponent {
  /** The chosen questions, in the order of the quiz. */
  readonly rows = input<QuizPointsRow[]>([]);

  /** Emits the 0-based position of the question and the points typed. */
  readonly pointsChange = output<{ index: number; value: string }>();
}
