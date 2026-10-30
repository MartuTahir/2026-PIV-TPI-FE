import { LowerCasePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  model,
  output,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCheckbox,
  GenericConfirmModal,
  GenericDropdown,
  GenericIcon,
  GenericInput,
  GenericMenuItem,
  GenericRadioGroup,
  GenericRadioOption,
  GenericSwitch,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { StatusFamily, statusView } from '../../../../../core/ui/status/status-tone';
import { TheoryTranslate } from '../../data-access/theory-translate';

import {
  DraftQuestionForm,
  MULTIPLE_CHOICE_OPTIONS,
  canApproveQuestion,
  canRegenerate,
  editOf,
  toQuestionEdit,
  validateQuestionEdit,
} from '../../data-access/draft-review.rules';
import {
  DraftQuestion,
  DraftQuestionEdit,
  DraftQuestionReviewStatus,
  GENERATED_QUESTION_DIFFICULTY_LABELS,
  GENERATED_QUESTION_TYPE_LABELS,
} from '../../data-access/question-generator.models';

import { DraftAnswerEditorComponent } from './draft-answer-editor.component';
import { DraftAnswerViewComponent } from './draft-answer-view.component';

/** Translation key of each review state; always shown as text, never by color alone. */
export const REVIEW_STATUS_LABELS: Record<DraftQuestionReviewStatus, string> = {
  PENDING: 'theoretical.draftQuestion.status.PENDING',
  APPROVED: 'theoretical.draftQuestion.status.APPROVED',
  DISCARDED: 'theoretical.draftQuestion.status.DISCARDED',
};

/** The family of each review state in the shared status map, which decides how it looks. */
const REVIEW_STATUS_FAMILIES: Record<DraftQuestionReviewStatus, StatusFamily> = {
  PENDING: 'idle',
  APPROVED: 'done',
  DISCARDED: 'failed',
};

const TRUE_FALSE_OPTIONS: GenericRadioOption[] = [
  { value: 'true', label: 'theoretical.draftQuestion.answer.true' },
  { value: 'false', label: 'theoretical.draftQuestion.answer.false' },
];

/** What the professor asked to do with a question. */
export type DraftQuestionAction =
  | { kind: 'review'; status: DraftQuestionReviewStatus }
  | { kind: 'edit'; edit: DraftQuestionEdit }
  | { kind: 'regenerate' };

/**
 * One generated question of the draft (HU86): what the student would see, the
 * answer, the fragment of the material it was written from and the review
 * actions. Everything the model wrote is shown as text, never as HTML (CA8).
 * Presentational: the page sends the actions to llm-service.
 */
@Component({
  selector: 'app-draft-question-card',
  imports: [
    LowerCasePipe,
    TPipe,
    DraftAnswerEditorComponent,
    DraftAnswerViewComponent,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCheckbox,
    GenericConfirmModal,
    GenericDropdown,
    GenericIcon,
    GenericInput,
    GenericRadioGroup,
    GenericSwitch,
    GenericTextarea,
  ],
  template: `
    @let q = question();
    <article
      class="question"
      [class.highlighted]="highlighted()"
      [attr.data-status]="q.reviewStatus"
      [attr.aria-labelledby]="'question-' + q.id"
    >
      <header class="header">
        <h3
          class="title"
          [id]="'question-' + q.id"
          [attr.aria-label]="'theoretical.draftQuestion.question' | t: { number: q.position }"
        >
          {{ q.position }}
        </h3>
        <span class="meta">
          {{ typeLabels[q.type] | t }} ·
          {{
            'theoretical.draftQuestion.requestedDifficulty'
              | t: { difficulty: difficultyLabels[q.difficulty] | t | lowercase }
          }}
        </span>
        <generic-badge [tone]="status().tone" [appearance]="status().appearance" size="sm">
          @if (status().icon; as icon) {
            <generic-icon [name]="icon" [size]="14" />
          }
          {{ statusLabels[q.reviewStatus] | t }}
        </generic-badge>
        @if (highlighted()) {
          <span class="flag">{{ 'theoretical.draftQuestion.highlight' | t }}</span>
        }
        @if (selectable()) {
          <!-- HU120: picked for an action on several questions at once. -->
          <generic-checkbox
            class="select"
            [label]="'theoretical.draftQuestion.select' | t: { number: q.position }"
            [disabled]="busy()"
            [checked]="selected()"
            (checkedChange)="selected.set($event)"
          />
        }
        @if (compact()) {
          <generic-button
            class="undo"
            variant="ghost"
            size="sm"
            [ariaLabel]="'theoretical.draftQuestion.undoApproval' | t: { number: q.position }"
            [disabled]="busy()"
            (click)="action.emit({ kind: 'review', status: 'PENDING' })"
          >
            {{ 'theoretical.draftQuestion.undo' | t }}
          </generic-button>
        }
      </header>

      @if (q.generationFailed) {
        <generic-callout tone="warning" [title]="'theoretical.draftQuestion.generationError' | t">
          <p>{{ 'theoretical.draftQuestion.generationHint' | t }}</p>
          @if (q.failureReasons?.length) {
            <ul>
              @for (reason of q.failureReasons; track reason) {
                <li>{{ reason }}</li>
              }
            </ul>
          }
        </generic-callout>
      }

      @if (editing()) {
        <div class="edit">
          <generic-textarea
            [label]="'theoretical.draftQuestion.statement' | t"
            [rows]="3"
            [value]="draft().statement"
            (valueChange)="patch({ statement: $event })"
          />
          @switch (q.type) {
            @case ('MULTIPLE_CHOICE') {
              @for (index of optionIndexes; track index) {
                <generic-input
                  [label]="'theoretical.draftQuestion.option' | t: { number: index + 1 }"
                  [value]="draft().options?.[index] ?? ''"
                  (valueChange)="setOption(index, $event)"
                />
              }
              <generic-radio-group
                [label]="'theoretical.draftQuestion.correctOption' | t"
                [name]="'correct-' + q.id"
                [options]="optionChoices()"
                [value]="draft().correctOptionIndex?.toString()"
                (valueChange)="patch({ correctOptionIndex: toIndex($event) })"
              />
            }
            @case ('TRUE_FALSE') {
              <generic-radio-group
                [label]="'theoretical.draftQuestion.trueFalse' | t"
                [name]="'answer-' + q.id"
                [options]="trueFalseOptions()"
                [value]="draft().correctAnswer?.toString()"
                (valueChange)="patch({ correctAnswer: $event === 'true' })"
              />
            }
            @case ('SHORT_ANSWER') {
              <generic-input
                [label]="'theoretical.draftQuestion.expectedWord' | t"
                [value]="draft().expectedAnswer ?? ''"
                (valueChange)="patch({ expectedAnswer: $event })"
              />
            }
            @case ('OPEN_ANSWER') {
              <generic-textarea
                [label]="'theoretical.draftQuestion.guide' | t"
                [rows]="4"
                [value]="draft().expectedAnswer ?? ''"
                (valueChange)="patch({ expectedAnswer: $event })"
              />
            }
            @default {
              <app-draft-answer-editor
                [type]="q.type"
                [form]="draft()"
                [questionId]="q.id"
                (formChange)="patch($event)"
              />
            }
          }
          @if (editErrors().length > 0) {
            <ul class="errors" role="alert">
              @for (error of editErrors(); track error) {
                <li>{{ error }}</li>
              }
            </ul>
          }
          <div class="actions">
            <generic-button variant="ghost" size="sm" (click)="cancelEdit()">
              {{ 'theoretical.draftQuestion.cancel' | t }}
            </generic-button>
            <generic-button variant="primary" size="sm" [disabled]="busy()" (click)="saveEdit()">
              {{
                (busy() ? 'theoretical.draftQuestion.saving' : 'theoretical.draftQuestion.save') | t
              }}
            </generic-button>
          </div>
        </div>
      } @else {
        <p class="statement">{{ q.statement }}</p>
      }

      @if (!editing() && !compact()) {
        <div class="answer">
          @switch (q.type) {
            @case ('MULTIPLE_CHOICE') {
              <ol class="options">
                @for (option of q.options ?? []; track $index) {
                  <li class="option" [class.correct]="$index === q.correctOptionIndex">
                    <span class="letter" aria-hidden="true">{{ letter($index) }}</span>
                    <span class="option-text">{{ option }}</span>
                    @if ($index === q.correctOptionIndex) {
                      <generic-badge tone="success" appearance="soft" size="sm">
                        {{ 'theoretical.draftQuestion.correctBadge' | t }}
                      </generic-badge>
                    }
                  </li>
                }
              </ol>
            }
            @case ('TRUE_FALSE') {
              <p class="true-false">
                <span class="visually-hidden">
                  {{ 'theoretical.draftQuestion.answerLabel' | t }}
                </span>
                <generic-badge tone="success" appearance="soft" size="sm">
                  {{
                    (q.correctAnswer
                      ? 'theoretical.draftQuestion.answer.true'
                      : 'theoretical.draftQuestion.answer.false'
                    ) | t
                  }}
                </generic-badge>
              </p>
            }
            @case ('SHORT_ANSWER') {
              <div class="guide">
                <strong class="guide-title">{{ 'theoretical.draftQuestion.expected' | t }}</strong>
                <p>{{ q.expectedAnswer }}</p>
              </div>
            }
            @case ('OPEN_ANSWER') {
              <div class="guide">
                <strong class="guide-title">
                  {{ 'theoretical.draftQuestion.guideLabel' | t }}
                </strong>
                <p>{{ q.expectedAnswer }}</p>
              </div>
            }
            @default {
              <app-draft-answer-view [question]="q" />
            }
          }
        </div>
      }

      @if (!editing()) {
        @if (asksAiCorrection()) {
          <!-- Still choosable on an approved version: the import is what carries it to the bank. -->
          <generic-switch
            [label]="'theoryForm.aiCorrectionLabel' | t"
            [disabled]="busy()"
            [checked]="aiCorrection()"
            (checkedChange)="aiCorrectionChange.emit($event)"
          />
        }
      }

      @if (!compact() && (q.source || (editable() && !editing()))) {
        <footer class="footer">
          @if (q.source; as source) {
            <!-- HU120: a quiet line, not a card; the warning stays in sight without opening it. -->
            <div class="source-line">
              @if (source.instructionSuspect) {
                <generic-badge
                  tone="gold"
                  size="sm"
                  [explanation]="'theoretical.draftQuestion.suspiciousHint' | t"
                >
                  {{ 'theoretical.draftQuestion.suspicious' | t }}
                </generic-badge>
              }
              <generic-icon name="pdf" [size]="14" />
              <!-- A small link, not a disclosure: the kit draws a disclosure title too loud for a footnote. -->
              <generic-button
                variant="link"
                size="sm"
                [ariaExpanded]="sourceOpen()"
                [ariaControls]="'source-' + q.id"
                (click)="sourceOpen.set(!sourceOpen())"
              >
                {{
                  'theoretical.draftQuestion.sourceLine'
                    | t: { name: source.documentName, page: source.pageNumber }
                }}
              </generic-button>
            </div>
          }
          @if (editable() && !editing()) {
            <div class="actions">
              @if (q.reviewStatus !== 'DISCARDED') {
                <generic-button
                  variant="ghost"
                  size="sm"
                  destructive
                  [disabled]="busy()"
                  (click)="confirmingDiscard.set(true)"
                >
                  {{ 'theoretical.draftQuestion.discard' | t }}
                </generic-button>
              }
              @if (q.reviewStatus !== 'PENDING') {
                <generic-button
                  variant="ghost"
                  size="sm"
                  [disabled]="busy()"
                  (click)="action.emit({ kind: 'review', status: 'PENDING' })"
                >
                  {{ 'theoretical.draftQuestion.pending' | t }}
                </generic-button>
              }
              @if (q.reviewStatus !== 'APPROVED') {
                <!-- TODO(ui-kit#K6): the kit has no outlined success button or an icon input. -->
                <button
                  genericButton
                  type="button"
                  class="approve"
                  variant="ghost"
                  size="sm"
                  [disabled]="busy() || !approvable()"
                  (click)="action.emit({ kind: 'review', status: 'APPROVED' })"
                >
                  <generic-icon name="check" [size]="14" />
                  {{ 'theoretical.draftQuestion.approve' | t }}
                </button>
              }
              <generic-dropdown
                iconOnly
                align="right"
                [label]="'theoretical.draftQuestion.moreActions' | t: { number: q.position }"
                [items]="menuItems()"
                [disabled]="busy()"
                (itemSelect)="onMenu($event)"
              />
            </div>
          }
        </footer>
        @if (q.source && sourceOpen()) {
          <blockquote class="source" [id]="'source-' + q.id">{{ q.source.text }}</blockquote>
        }
        @if (editable() && !editing() && !regenerable()) {
          <p class="hint">{{ 'theoretical.draftQuestion.limit' | t }}</p>
        }
      }
    </article>

    <generic-confirm-modal
      destructive
      [(open)]="confirmingDiscard"
      [title]="'theoretical.draftQuestion.discardConfirm.title' | t: { number: q.position }"
      [message]="'theoretical.draftQuestion.discardConfirm.message' | t"
      [confirmLabel]="'theoretical.draftQuestion.discardConfirm.confirm' | t"
      [cancelLabel]="'theoretical.draftQuestion.cancel' | t"
      (confirmed)="action.emit({ kind: 'review', status: 'DISCARDED' })"
    />
  `,
  styles: [
    `
      .question {
        display: grid;
        gap: var(--space-3);
        padding: var(--space-4);
        border: 1px solid var(--tpi-border);
        border-radius: var(--radius-control);
        background: var(--tpi-surface);
      }

      .question.highlighted {
        border-color: var(--tpi-warning);
        border-width: 2px;
      }

      .header {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.5rem 0.75rem;
      }

      .select,
      .undo {
        margin-inline-start: auto;
      }

      .title {
        margin: 0;
        font-size: var(--fs-body);
        color: var(--tpi-text);
      }

      .meta,
      .hint {
        margin: 0;
        color: var(--tpi-text-secondary);
      }

      .flag {
        font-weight: 600;
        color: var(--tpi-warning);
      }

      .statement {
        margin: 0;
        white-space: pre-wrap;
        font-size: var(--fs-lead);
        color: var(--tpi-text);
      }

      .options {
        display: grid;
        gap: var(--space-2);
        margin: 0;
        padding: 0;
        list-style: none;
      }

      /* A row per option: its letter, its text and, in the correct one, the badge at the right. */
      .option {
        display: flex;
        align-items: center;
        gap: var(--space-3);
        padding: var(--space-2) var(--space-3);
        border: 1px solid var(--tpi-border);
        border-radius: var(--radius-control);
        background: var(--tpi-bg);
        color: var(--tpi-text);
      }

      .option.correct {
        border-color: var(--tpi-success);
        background: color-mix(in srgb, var(--tpi-success) 12%, transparent);
      }

      .letter {
        flex: none;
        font-weight: 600;
        color: var(--tpi-text-secondary);
      }

      .option-text {
        flex: 1;
        min-width: 0;
        overflow-wrap: anywhere;
      }

      .true-false {
        margin: 0;
      }

      .guide {
        display: grid;
        gap: var(--space-1);
        padding: var(--space-3);
        border: 1px solid var(--tpi-border);
        border-radius: var(--radius-control);
        background: var(--tpi-bg);
        color: var(--tpi-text);
      }

      .guide p {
        margin: 0;
        white-space: pre-wrap;
      }

      .guide-title {
        color: var(--tpi-text-secondary);
      }

      /* The source at the left and the review at the right, on one line while they fit. */
      .footer {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--space-2) var(--space-4);
      }

      .source-line {
        display: flex;
        flex: 1 1 14rem;
        flex-wrap: wrap;
        align-items: center;
        min-width: 0;
        gap: var(--space-1);
        color: var(--tpi-text-secondary);
      }

      .question .approve {
        border: 1px solid var(--tpi-success);
        color: var(--tpi-success);
      }

      .visually-hidden {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }

      /* The fragment reads as a quiet quote, smaller than the question it backs. */
      .source {
        margin: 0;
        padding-inline-start: var(--space-3);
        border-inline-start: 2px solid var(--tpi-border);
        white-space: pre-wrap;
        font-size: var(--fs-micro);
        color: var(--tpi-text-secondary);
      }

      .edit {
        display: grid;
        gap: 0.75rem;
      }

      .errors {
        margin: 0;
        color: var(--tpi-danger);
      }

      .actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: flex-end;
        margin-inline-start: auto;
        gap: var(--space-2);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DraftQuestionCardComponent {
  private readonly i18n = inject(I18nPort);
  private readonly t: TheoryTranslate = (key, params) => {
    this.i18n.lang();
    return this.i18n.t(key, params);
  };

  /** The question of the draft. */
  readonly question = input.required<DraftQuestion>();
  /** Whether the version is in review; an approved one is read-only (CA6). */
  readonly editable = input(false);
  /** Whether an action on this question is in flight. */
  readonly busy = input(false);
  /** Whether the page asks the professor to look at it (pending or from retired material). */
  readonly highlighted = input(false);
  /** Whether the fragment of the material is shown; folded by default, so it stays a footnote. */
  protected readonly sourceOpen = signal(false);

  /** Whether the question can be picked for an action on several at once. */
  readonly selectable = input(false);
  /** Whether the question is picked. */
  readonly selected = model(false);
  /** The professor asked to review, edit or regenerate the question. */
  readonly action = output<DraftQuestionAction>();
  /** Whether the course has AI; without it the switch is not offered. */
  readonly courseHasAi = input(false);
  /** Whether an open question is imported asking the AI correction. */
  readonly aiCorrection = input(true);
  /** The professor turned the AI correction of the question on or off. */
  readonly aiCorrectionChange = output<boolean>();

  protected readonly typeLabels = GENERATED_QUESTION_TYPE_LABELS;
  protected readonly difficultyLabels = GENERATED_QUESTION_DIFFICULTY_LABELS;
  protected readonly statusLabels = REVIEW_STATUS_LABELS;
  protected readonly trueFalseOptions = computed(() =>
    TRUE_FALSE_OPTIONS.map(option => ({ ...option, label: this.t(option.label) })),
  );
  protected readonly optionIndexes = Array.from({ length: MULTIPLE_CHOICE_OPTIONS }, (_, i) => i);

  protected readonly editing = signal(false);
  /** Whether the discard confirmation is open; discarding keeps the question out of the bank. */
  protected readonly confirmingDiscard = signal(false);

  /** The edition in progress; it restarts from the question each time it changes. */
  protected readonly draft = linkedSignal<DraftQuestion, DraftQuestionForm>({
    source: this.question,
    computation: question => editOf(question),
  });

  /** How the review state looks, from the shared status map. */
  protected readonly status = computed(() =>
    statusView(REVIEW_STATUS_FAMILIES[this.question().reviewStatus]),
  );

  /**
   * HU92: during the review an approved question folds to its statement and one way back, leaving
   * attention for the pending ones. It stays whole while it carries a warning to read.
   */
  protected readonly compact = computed(() => {
    const q = this.question();
    return (
      this.editable() &&
      !this.editing() &&
      q.reviewStatus === 'APPROVED' &&
      !this.highlighted() &&
      !q.source?.instructionSuspect
    );
  });

  private readonly triedToSave = signal(false);

  protected readonly editErrors = computed(() =>
    this.triedToSave() ? validateQuestionEdit(this.question().type, this.draft(), this.t) : [],
  );

  /** Only an open question of a course with AI can be imported asking the AI correction, and a discarded one is not imported. */
  protected readonly asksAiCorrection = computed(() => {
    const q = this.question();
    return (
      this.courseHasAi() &&
      q.type === 'OPEN_ANSWER' &&
      q.reviewStatus !== 'DISCARDED' &&
      !q.generationFailed
    );
  });

  protected readonly approvable = computed(() => canApproveQuestion(this.question()));

  protected readonly regenerable = computed(() => canRegenerate(this.question()));

  protected readonly regenerateLabel = computed(() => {
    if (this.busy()) {
      return this.t('theoretical.draftQuestion.working');
    }
    const left = this.question().regenerationsLeft;
    return this.t('theoretical.draftQuestion.regenerate', { count: left });
  });

  /** What does not need to be at hand on every card: editing and regenerating. */
  protected readonly menuItems = computed<GenericMenuItem[]>(() => [
    ...(this.question().generationFailed
      ? []
      : [{ id: 'edit', label: this.t('theoretical.draftQuestion.edit') }]),
    { id: 'regenerate', label: this.regenerateLabel(), disabled: !this.regenerable() },
  ]);

  protected onMenu(item: GenericMenuItem): void {
    if (item.id === 'edit') {
      this.startEdit();
    } else {
      this.action.emit({ kind: 'regenerate' });
    }
  }

  /** The letter of an option, as the student sees it. */
  protected letter(index: number): string {
    return String.fromCodePoint('A'.codePointAt(0)! + index);
  }

  protected readonly optionChoices = computed<GenericRadioOption[]>(() =>
    this.optionIndexes.map(index => {
      const text = this.draft().options?.[index]?.trim() ?? '';
      return {
        value: String(index),
        label:
          text === ''
            ? this.t('theoretical.draftQuestion.optionFallback', { number: index + 1 })
            : text,
      };
    }),
  );

  protected toIndex(value: string | undefined): number | undefined {
    return value === undefined ? undefined : Number(value);
  }

  protected patch(change: Partial<DraftQuestionForm>): void {
    this.draft.update(current => ({ ...current, ...change }));
  }

  protected setOption(index: number, text: string): void {
    const options = [...(this.draft().options ?? [])];
    while (options.length < MULTIPLE_CHOICE_OPTIONS) {
      options.push('');
    }
    options[index] = text;
    this.patch({ options });
  }

  protected startEdit(): void {
    this.draft.set(editOf(this.question()));
    this.triedToSave.set(false);
    this.editing.set(true);
  }

  protected cancelEdit(): void {
    this.editing.set(false);
  }

  protected saveEdit(): void {
    this.triedToSave.set(true);
    if (this.editErrors().length > 0) {
      return;
    }
    this.action.emit({ kind: 'edit', edit: toQuestionEdit(this.question().type, this.draft()) });
    this.editing.set(false);
  }
}
