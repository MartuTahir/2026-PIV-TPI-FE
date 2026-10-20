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
          <span class="required-star" aria-hidden="true">*</span>
        }
      </div>

      <div class="options-pills" role="radiogroup" [attr.aria-label]="question().questionText">
        @for (opt of options; track opt.code) {
          <!-- ui-kit#165: custom pill radio button -->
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
  styleUrl: './survey-importance-options.component.css',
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
