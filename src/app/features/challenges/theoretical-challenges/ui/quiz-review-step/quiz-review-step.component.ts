import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericButton, GenericCallout } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';
import { MODE_STEP, POINTS_STEP, QUESTIONS_STEP } from '../../data-access/compose-steps';

/** One chosen question, as the review lists it. */
export interface QuizReviewQuestion {
  key: string;
  /** 1-based position of the question in the quiz. */
  position: number;
  statement: string;
  typeLabel: string;
  /** Points as the professor typed them. */
  points: string;
}

/**
 * Last step of the quiz composition: a read-only summary of the mode, the questions and the
 * score, with a way back to the step that edits each part. Presentational: the container
 * formats every label and saves.
 */
@Component({
  selector: 'app-quiz-review-step',
  imports: [GenericButton, GenericCallout, TPipe],
  template: `
    <section class="review-section" aria-labelledby="quiz-review-title">
      <div>
        <h2 id="quiz-review-title">{{ 'myQuiz.review.title' | t }}</h2>
        <p class="review-description">{{ 'myQuiz.review.description' | t }}</p>
      </div>

      <section class="review-block" aria-labelledby="quiz-review-mode">
        <header class="review-block-header" [attr.data-edit-step]="modeStep">
          <h3 id="quiz-review-mode">{{ 'myQuiz.steps.mode' | t }}</h3>
          <generic-button variant="link" size="sm" (click)="editStep.emit(modeStep)">
            {{ 'myQuiz.review.edit' | t }}
          </generic-button>
        </header>
        <dl class="review-facts">
          <div>
            <dt>{{ 'myQuiz.review.mode' | t }}</dt>
            <dd>{{ modeLabel() }}</dd>
          </div>
          <div>
            <dt>{{ 'myQuiz.mode.navigation' | t }}</dt>
            <dd>{{ navigationLabel() }}</dd>
          </div>
          @if (levelLabel(); as level) {
            <div>
              <dt>{{ 'myQuiz.mode.level' | t }}</dt>
              <dd>{{ level }}</dd>
            </div>
          }
        </dl>
      </section>

      <section class="review-block" aria-labelledby="quiz-review-questions">
        <header class="review-block-header" [attr.data-edit-step]="questionsStep">
          <h3 id="quiz-review-questions">
            {{ 'myQuiz.review.questions' | t }}
            <span class="review-count">({{ questions().length }})</span>
          </h3>
          <generic-button variant="link" size="sm" (click)="editStep.emit(questionsStep)">
            {{ 'myQuiz.review.edit' | t }}
          </generic-button>
        </header>
        <ol class="review-questions">
          @for (question of questions(); track question.key) {
            <li>
              <span class="review-position">{{ question.position }}</span>
              <span class="review-statement">{{ question.statement }}</span>
              <span class="review-type">{{ question.typeLabel }}</span>
              <span class="review-points">{{ question.points }}</span>
            </li>
          }
        </ol>
      </section>

      <section class="review-block" aria-labelledby="quiz-review-score">
        <header class="review-block-header" [attr.data-edit-step]="pointsStep">
          <h3 id="quiz-review-score">{{ 'myQuiz.steps.points' | t }}</h3>
          <generic-button variant="link" size="sm" (click)="editStep.emit(pointsStep)">
            {{ 'myQuiz.review.edit' | t }}
          </generic-button>
        </header>
        <dl class="review-facts">
          <div>
            <dt>{{ 'myQuiz.review.scale' | t }}</dt>
            <dd>{{ scaleLabel() }}</dd>
          </div>
          <div>
            <dt>{{ 'myQuiz.review.total' | t }}</dt>
            <dd>{{ totalLabel() }} / {{ fullScoreLabel() }}</dd>
          </div>
        </dl>
      </section>

      @if (blockedReason(); as reason) {
        <generic-callout tone="gold" [title]="'myQuiz.review.blockedTitle' | t">
          <p>{{ reason }}</p>
        </generic-callout>
      }
      @if (submitError(); as errorMessage) {
        <generic-callout tone="danger" [title]="'myQuiz.save.errorTitle' | t">
          <p>{{ errorMessage }}</p>
        </generic-callout>
      }
    </section>
  `,
  styles: `
    .review-section {
      display: grid;
      gap: 1rem;
    }

    .review-section h2 {
      margin: 0 0 0.25rem;
      font-size: 1.125rem;
    }

    .review-description {
      margin: 0;
      color: var(--tpi-text-secondary);
    }

    .review-block {
      display: grid;
      gap: 0.75rem;
      padding: 1rem;
      border: 1px solid var(--tpi-border);
      border-radius: var(--tpi-radius-md);
      background: var(--tpi-surface);
    }

    .review-block-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
    }

    .review-block-header h3 {
      margin: 0;
      font-size: 1rem;
    }

    .review-count {
      color: var(--tpi-text-secondary);
      font-weight: 400;
    }

    .review-facts {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem 2rem;
      margin: 0;
    }

    .review-facts dt {
      color: var(--tpi-text-secondary);
      font-size: 0.825rem;
    }

    .review-facts dd {
      margin: 0;
      font-weight: 600;
    }

    .review-questions {
      display: grid;
      gap: 0.5rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .review-questions li {
      display: grid;
      grid-template-columns: 2rem minmax(0, 1fr) auto 4rem;
      gap: 0.75rem;
      align-items: baseline;
    }

    .review-position {
      color: var(--tpi-primary);
      font-weight: 800;
      font-variant-numeric: tabular-nums;
    }

    .review-statement {
      overflow-wrap: anywhere;
    }

    .review-type {
      color: var(--tpi-text-secondary);
      font-size: 0.825rem;
    }

    .review-points {
      text-align: end;
      font-variant-numeric: tabular-nums;
      font-weight: 600;
    }

    @media (width <= 44rem) {
      .review-questions li {
        grid-template-columns: 2rem minmax(0, 1fr) 4rem;
      }

      .review-type {
        display: none;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuizReviewStepComponent {
  readonly modeLabel = input.required<string>();

  readonly navigationLabel = input.required<string>();

  /** Shape of the arcade level; null in the classic mode, which has none. */
  readonly levelLabel = input<string | null>(null);

  readonly scaleLabel = input.required<string>();

  /** Points assigned so far, formatted for display. */
  readonly totalLabel = input.required<string>();

  /** Full score of the grade scale, formatted for display. */
  readonly fullScoreLabel = input.required<string>();

  readonly questions = input<QuizReviewQuestion[]>([]);

  /** Why the quiz cannot be saved yet; null once it is ready. */
  readonly blockedReason = input<string | null>(null);

  /** Why the last save failed; null when it did not. */
  readonly submitError = input<string | null>(null);

  /** Emits the index of the step the professor wants to edit. */
  readonly editStep = output<number>();

  protected readonly modeStep = MODE_STEP;
  protected readonly questionsStep = QUESTIONS_STEP;
  protected readonly pointsStep = POINTS_STEP;
}
