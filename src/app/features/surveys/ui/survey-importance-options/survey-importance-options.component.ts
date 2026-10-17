import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { TPipe } from '../../../../core/i18n';
import { AnswerSubmission, FormQuestion } from '../../data-access/survey.models';

export interface ImportanceOption {
  code: string;
  labelKey: string;
}

export const IMPORTANCE_OPTIONS: ImportanceOption[] = [
  { code: 'MUY_IMPORTANTE', labelKey: 'surveys.scale.importance.muyImportante' },
  { code: 'IMPORTANTE', labelKey: 'surveys.scale.importance.importante' },
  { code: 'POCO_IMPORTANTE', labelKey: 'surveys.scale.importance.pocoImportante' },
  { code: 'SIN_IMPORTANCIA', labelKey: 'surveys.scale.importance.sinImportancia' },
  { code: 'NO_CONTESTA', labelKey: 'surveys.scale.importance.noDeseaContestar' },
];

/**
 * Option selector for Importance scale questions.
 */
@Component({
  selector: 'app-survey-importance-options',
  standalone: true,
  imports: [TPipe],
  template: `
    <div class="importance-question" [class.is-answered]="isAnswered()">
      <div class="question-header">
        <span class="prompt-text">{{ question().questionText }}</span>
        @if (question().required) {
          <span class="required-star" [attr.title]="'surveys.matrix.required' | t">*</span>
        }
      </div>

      <div class="options-pills" role="radiogroup" [attr.aria-label]="question().questionText">
        @for (opt of options; track opt.code) {
          <button
            type="button"
            class="pill-btn"
            role="radio"
            [class.is-selected]="isSelected(opt.code)"
            [attr.aria-checked]="isSelected(opt.code)"
            (click)="selectOption(opt.code)"
          >
            <span class="pill-radio-dot"></span>
            <span class="pill-text">{{ opt.labelKey | t }}</span>
          </button>
        }
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }

    .importance-question {
      padding: 1rem;
      border: 1px solid var(--tpi-border, #cbd5e1);
      border-radius: var(--radius-card, 8px);
      background: var(--tpi-surface, #ffffff);
      display: flex;
      flex-direction: column;
      gap: 0.875rem;
    }

    .question-header {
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

    .options-pills {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }

    .pill-btn {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.5rem 0.875rem;
      border: 1px solid var(--tpi-border, #cbd5e1);
      border-radius: var(--radius-control, 6px);
      background: var(--tpi-surface-variant, #f8fafc);
      color: var(--tpi-text, #0f172a);
      font-size: 0.875rem;
      cursor: pointer;
      transition: all 0.15s ease;
    }

    .pill-btn:hover {
      background: var(--tpi-surface-variant, #e2e8f0);
      border-color: var(--tpi-primary, #0284c7);
    }

    .pill-btn:focus-visible {
      outline: 2px solid var(--tpi-primary, #0284c7);
      outline-offset: 1px;
    }

    .pill-radio-dot {
      width: 0.875rem;
      height: 0.875rem;
      border-radius: 50%;
      border: 2px solid var(--tpi-border, #94a3b8);
      background: transparent;
      transition: all 0.15s ease;
    }

    .pill-btn.is-selected {
      background: var(--accent-primary-fill, #e0f2fe);
      border-color: var(--tpi-primary, #0284c7);
      color: var(--tpi-primary, #0284c7);
      font-weight: 600;
    }

    .pill-btn.is-selected .pill-radio-dot {
      border-color: var(--tpi-primary, #0284c7);
      background: var(--tpi-primary, #0284c7);
      box-shadow: inset 0 0 0 2px var(--tpi-surface, #ffffff);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SurveyImportanceOptionsComponent {
  readonly question = input.required<FormQuestion>();
  readonly selectedOption = input<string | null>(null);

  readonly answerSelected = output<AnswerSubmission>();

  readonly options = IMPORTANCE_OPTIONS;

  isAnswered(): boolean {
    return !!this.selectedOption();
  }

  isSelected(code: string): boolean {
    return this.selectedOption() === code;
  }

  selectOption(code: string): void {
    this.answerSelected.emit({
      questionId: this.question().questionId,
      selectedOption: code,
    });
  }
}
