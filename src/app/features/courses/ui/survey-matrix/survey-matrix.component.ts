import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { AnswerSubmission, FormQuestion } from '../../data-access/survey.models';

export interface MatrixOption {
  code: string;
  labelKey: string;
  shortLabel: string;
}

export const UTN_STANDARD_OPTIONS: MatrixOption[] = [
  { code: 'EXCELENTE', labelKey: 'surveys.scale.utn.excelente', shortLabel: 'E' },
  { code: 'MUY_BUENO', labelKey: 'surveys.scale.utn.muyBueno', shortLabel: 'MB' },
  { code: 'BUENO', labelKey: 'surveys.scale.utn.bueno', shortLabel: 'B' },
  { code: 'REGULAR', labelKey: 'surveys.scale.utn.regular', shortLabel: 'R' },
  { code: 'MALO', labelKey: 'surveys.scale.utn.malo', shortLabel: 'M' },
  { code: 'NO_CONTESTA', labelKey: 'surveys.scale.utn.noContesta', shortLabel: 'N/C' },
];

/**
 * Matrix layout for evaluating criteria against standard Likert scale options.
 * Composes the institutional GenericTable for accessible table semantics.
 */
@Component({
  selector: 'app-survey-matrix',
  standalone: true,
  imports: [GenericTable, GenericTableCell, TPipe],
  template: `
    <div
      class="matrix-wrapper"
      role="region"
      [attr.aria-label]="title() || ('surveys.matrix.label' | t)"
    >
      <generic-table
        [columns]="columns()"
        [rows]="tableRows()"
        [searchable]="false"
        [pageSize]="tableRows().length || 10"
        [emptyMessage]="'surveys.matrix.empty' | t"
      >
        <ng-template genericTableCell="prompt" let-row>
          <div class="cell-prompt">
            <span class="prompt-text">{{ row.prompt }}</span>
            @if (row.required) {
              <span class="required-star" [attr.title]="'surveys.matrix.required' | t">*</span>
            }
          </div>
        </ng-template>

        @for (opt of options; track opt.code) {
          <ng-template [genericTableCell]="opt.code" let-row>
            <div class="cell-option">
              <button
                type="button"
                class="option-pill"
                [class.is-selected]="isSelected(row.questionId, opt.code)"
                [attr.aria-label]="row.prompt + ': ' + (opt.labelKey | t)"
                [attr.aria-pressed]="isSelected(row.questionId, opt.code)"
                (click)="selectOption(row.questionId, opt.code)"
              >
                <span class="pill-indicator"></span>
                <span class="pill-code">{{ opt.shortLabel }}</span>
              </button>
            </div>
          </ng-template>
        }
      </generic-table>
    </div>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
    }

    .matrix-wrapper {
      width: 100%;
      overflow-x: auto;
    }

    .cell-prompt {
      display: flex;
      align-items: baseline;
      gap: 0.375rem;
      padding: 0.25rem 0;
      color: var(--tpi-text, #0f172a);
      line-height: 1.4;
    }

    .prompt-text {
      flex: 1;
    }

    .required-star {
      color: var(--tpi-danger, #ef4444);
      font-weight: 700;
    }

    .cell-option {
      display: flex;
      justify-content: center;
      padding: 0.125rem;
    }

    .option-pill {
      display: inline-flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      width: 100%;
      min-width: 2.25rem;
      min-height: 2.5rem;
      padding: 0.25rem;
      border: 1px solid transparent;
      border-radius: var(--radius-control, 6px);
      background: transparent;
      cursor: pointer;
      color: var(--tpi-text-muted, #64748b);
      transition: all 0.15s ease;
    }

    .option-pill:hover {
      background: var(--tpi-surface-variant, #e2e8f0);
      color: var(--tpi-text, #0f172a);
    }

    .option-pill:focus-visible {
      outline: 2px solid var(--tpi-primary, #0284c7);
      outline-offset: 1px;
    }

    .pill-indicator {
      width: 1rem;
      height: 1rem;
      border-radius: 50%;
      border: 2px solid var(--tpi-border, #94a3b8);
      background: transparent;
      margin-bottom: 0.125rem;
      transition: all 0.15s ease;
    }

    .pill-code {
      font-size: 0.6875rem;
      font-weight: 700;
      letter-spacing: 0.05em;
    }

    .option-pill.is-selected {
      background: var(--accent-primary-fill, #e0f2fe);
      border-color: var(--tpi-primary, #0284c7);
      color: var(--tpi-primary, #0284c7);
    }

    .option-pill.is-selected .pill-indicator {
      border-color: var(--tpi-primary, #0284c7);
      background: var(--tpi-primary, #0284c7);
      box-shadow: inset 0 0 0 2px var(--tpi-surface, #ffffff);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SurveyMatrixComponent {
  private readonly i18n = inject(I18nPort);

  readonly title = input<string>('');
  readonly promptColumnLabel = input<string>('');
  readonly questions = input<FormQuestion[]>([]);
  readonly targetProfessorId = input<string | null>(null);
  readonly answers = input<Record<string, AnswerSubmission>>({});

  readonly answerSelected = output<AnswerSubmission>();

  readonly options = UTN_STANDARD_OPTIONS;

  readonly columns = computed<GenericTableColumn[]>(() => {
    const promptHeader = this.promptColumnLabel() || this.i18n.t('surveys.matrix.promptHeader');
    const cols: GenericTableColumn[] = [
      {
        key: 'prompt',
        header: promptHeader,
        align: 'left',
        width: '42%',
      },
    ];

    for (const opt of this.options) {
      cols.push({
        key: opt.code,
        header: this.i18n.t(opt.labelKey),
        align: 'center',
        width: '9.6%',
      });
    }

    return cols;
  });

  readonly tableRows = computed<GenericTableRow[]>(() => {
    return this.questions().map((q, idx) => ({
      questionId: q.questionId,
      prompt: `${idx + 1}. ${q.questionText}`,
      required: q.required,
      EXCELENTE: 'EXCELENTE',
      MUY_BUENO: 'MUY_BUENO',
      BUENO: 'BUENO',
      REGULAR: 'REGULAR',
      MALO: 'MALO',
      NO_CONTESTA: 'NO_CONTESTA',
    }));
  });

  private answerKey(questionId: string): string {
    const profId = this.targetProfessorId();
    return profId ? `${questionId}_${profId}` : questionId;
  }

  isSelected(questionId: string, optionCode: string): boolean {
    const key = this.answerKey(questionId);
    const ans = this.answers()[key];
    return ans?.selectedOption === optionCode;
  }

  selectOption(questionId: string, optionCode: string): void {
    this.answerSelected.emit({
      questionId,
      targetProfessorId: this.targetProfessorId(),
      selectedOption: optionCode,
    });
  }
}
