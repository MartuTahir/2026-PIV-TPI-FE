import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { TPipe } from '../../../../core/i18n';
import { AnswerSubmission, FormQuestion } from '../../data-access/survey.models';

/**
 * Net Promoter Score (NPS) 1 to 10 rating component.
 */
@Component({
  selector: 'app-survey-nps',
  standalone: true,
  imports: [TPipe],
  template: `
    <div class="nps-container" [class.is-answered]="isAnswered()">
      <div class="nps-header">
        <span class="prompt-text">{{ question().questionText }}</span>
        @if (question().required) {
          <span class="required-star" [attr.title]="'surveys.matrix.required' | t">*</span>
        }
      </div>

      <div class="nps-scale" role="radiogroup" [attr.aria-label]="question().questionText">
        @for (score of scores; track score) {
          <button
            type="button"
            class="nps-btn"
            role="radio"
            [class.is-selected]="selectedValue() === score"
            [class.score-detractor]="score <= 6"
            [class.score-passive]="score === 7 || score === 8"
            [class.score-promoter]="score >= 9"
            [attr.aria-checked]="selectedValue() === score"
            [attr.aria-label]="score + ' de 10'"
            (click)="selectScore(score)"
          >
            {{ score }}
          </button>
        }
      </div>

      <div class="nps-legend">
        <span class="legend-detractor">{{ 'surveys.nps.notLikely' | t }}</span>
        <span class="legend-promoter">{{ 'surveys.nps.veryLikely' | t }}</span>
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }

    .nps-container {
      padding: 1.25rem;
      border: 1px solid var(--tpi-border, #cbd5e1);
      border-radius: var(--radius-card, 8px);
      background: var(--tpi-surface, #ffffff);
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .nps-header {
      font-size: 0.9375rem;
      font-weight: 600;
      color: var(--tpi-text, #0f172a);
      line-height: 1.4;
      display: flex;
      align-items: baseline;
      gap: 0.25rem;
    }

    .required-star {
      color: var(--tpi-danger, #ef4444);
    }

    .nps-scale {
      display: grid;
      grid-template-columns: repeat(10, 1fr);
      gap: 0.375rem;
    }

    .nps-btn {
      aspect-ratio: 1;
      min-height: 2.75rem;
      display: flex;
      align-items: center;
      justify-content: center;
      border: 1px solid var(--tpi-border, #cbd5e1);
      border-radius: var(--radius-control, 6px);
      background: var(--tpi-surface-variant, #f8fafc);
      color: var(--tpi-text, #0f172a);
      font-size: 1rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.15s ease;
    }

    .nps-btn:hover {
      border-color: var(--tpi-primary, #0284c7);
      background: var(--tpi-surface-variant, #e2e8f0);
      transform: translateY(-1px);
    }

    .nps-btn:focus-visible {
      outline: 2px solid var(--tpi-primary, #0284c7);
      outline-offset: 1px;
    }

    .nps-btn.is-selected {
      border-color: var(--tpi-primary, #0284c7);
      color: #ffffff;
      transform: translateY(-2px);
      box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
    }

    .nps-btn.is-selected.score-detractor {
      background: #ef4444;
      border-color: #dc2626;
    }

    .nps-btn.is-selected.score-passive {
      background: #f59e0b;
      border-color: #d97706;
    }

    .nps-btn.is-selected.score-promoter {
      background: #10b981;
      border-color: #059669;
    }

    .nps-legend {
      display: flex;
      justify-content: space-between;
      font-size: 0.75rem;
      font-weight: 600;
      color: var(--tpi-text-muted, #64748b);
      padding-inline: 0.25rem;
    }

    @media (max-width: 640px) {
      .nps-scale {
        grid-template-columns: repeat(5, 1fr);
        gap: 0.5rem;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SurveyNpsComponent {
  readonly question = input.required<FormQuestion>();
  readonly selectedValue = input<number | null>(null);

  readonly answerSelected = output<AnswerSubmission>();

  readonly scores = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

  isAnswered(): boolean {
    return this.selectedValue() !== null && this.selectedValue() !== undefined;
  }

  selectScore(score: number): void {
    this.answerSelected.emit({
      questionId: this.question().questionId,
      numericValue: score,
    });
  }
}
