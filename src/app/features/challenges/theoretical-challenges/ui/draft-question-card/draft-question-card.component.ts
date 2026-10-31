import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericConfirmModal,
  GenericInput,
  GenericRadioGroup,
  GenericRadioOption,
  GenericSwitch,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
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

const REVIEW_STATUS_TONES: Record<DraftQuestionReviewStatus, 'neutral' | 'success' | 'danger'> = {
  PENDING: 'neutral',
  APPROVED: 'success',
  DISCARDED: 'danger',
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
    TPipe,
    DraftAnswerEditorComponent,
    DraftAnswerViewComponent,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCheckbox,
    GenericConfirmModal,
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
        <h3 class="title" [id]="'question-' + q.id">
          {{ 'theoretical.draftQuestion.question' | t: { number: q.position } }}
        </h3>
        <span class="meta">
          {{ typeLabels[q.type] | t }} · {{ difficultyLabels[q.difficulty] | t }}
        </span>
        <generic-badge [tone]="statusTones[q.reviewStatus]" appearance="outline" size="sm">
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
        <div class="answer">
          @switch (q.type) {
            @case ('MULTIPLE_CHOICE') {
              <ol class="options">
                @for (option of q.options ?? []; track $index) {
                  <li [class.correct]="$index === q.correctOptionIndex">
                    {{ option }}
                    @if ($index === q.correctOptionIndex) {
                      <strong>{{ 'theoretical.draftQuestion.correct' | t }}</strong>
                    }
                  </li>
                }
              </ol>
            }
            @case ('TRUE_FALSE') {
              <p>
                {{ 'theoretical.draftQuestion.answerLabel' | t }}
                <strong>
                  {{
                    (q.correctAnswer
                      ? 'theoretical.draftQuestion.answer.true'
                      : 'theoretical.draftQuestion.answer.false'
                    ) | t
                  }}
                </strong>
              </p>
            }
            @case ('SHORT_ANSWER') {
              <p>
                {{ 'theoretical.draftQuestion.expected' | t }}
                <strong>{{ q.expectedAnswer }}</strong>
              </p>
            }
            @case ('OPEN_ANSWER') {
              <p class="guide">
                {{ 'theoretical.draftQuestion.guideLabel' | t }} {{ q.expectedAnswer }}
              </p>
            }
            @default {
              <app-draft-answer-view [question]="q" />
            }
          }
        </div>
        @if (asksAiCorrection()) {
          <!-- Still choosable on an approved version: the import is what carries it to the bank. -->
          <generic-switch
            [label]="'theoryForm.aiCorrectionLabel' | t"
            [hint]="'theoryForm.aiCorrectionHint' | t"
            [disabled]="busy()"
            [checked]="aiCorrection()"
            (checkedChange)="aiCorrectionChange.emit($event)"
          />
        }
      }

      @if (q.source; as source) {
        <!-- HU120: a quiet line, not a card; the warning stays in sight without opening it. -->
        <div class="source-block">
          @if (source.instructionSuspect) {
            <generic-badge
              tone="gold"
              size="sm"
              [explanation]="'theoretical.draftQuestion.suspiciousHint' | t"
            >
              {{ 'theoretical.draftQuestion.suspicious' | t }}
            </generic-badge>
          }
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
          @if (sourceOpen()) {
            <blockquote class="source" [id]="'source-' + q.id">{{ source.text }}</blockquote>
          }
        </div>
      }

      @if (editable() && !editing()) {
        <div class="actions">
          @if (q.reviewStatus !== 'APPROVED') {
            <generic-button
              variant="success"
              size="sm"
              [disabled]="busy() || !approvable()"
              (click)="action.emit({ kind: 'review', status: 'APPROVED' })"
            >
              {{ 'theoretical.draftQuestion.approve' | t }}
            </generic-button>
          }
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
          @if (!q.generationFailed) {
            <generic-button variant="secondary" size="sm" [disabled]="busy()" (click)="startEdit()">
              {{ 'theoretical.draftQuestion.edit' | t }}
            </generic-button>
          }
          <generic-button
            variant="secondary"
            size="sm"
            [disabled]="busy() || !regenerable()"
            (click)="confirmingRegenerate.set(true)"
          >
            {{ regenerateLabel() }}
          </generic-button>
        </div>
        @if (!regenerable()) {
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

    <!-- Regenerating replaces the question, saved edits included, and spends one of its tries. -->
    <generic-confirm-modal
      destructive
      [(open)]="confirmingRegenerate"
      [title]="'theoretical.draftQuestion.regenerateConfirm.title' | t: { number: q.position }"
      [message]="
        'theoretical.draftQuestion.regenerateConfirm.message' | t: { count: q.regenerationsLeft }
      "
      [confirmLabel]="'theoretical.draftQuestion.regenerateConfirm.confirm' | t"
      [cancelLabel]="'theoretical.draftQuestion.cancel' | t"
      (confirmed)="action.emit({ kind: 'regenerate' })"
    />
  `,
  styles: [
    `
      .question {
        display: grid;
        gap: 0.75rem;
        padding: 1rem;
        border: 1px solid var(--tpi-border);
        border-radius: 0.5rem;
      }

      .question.highlighted {
        border-color: var(--tpi-warning);
        border-width: 2px;
      }

      /*
       * The status also has its label and the buttons; the strip only helps to scan the list. An
       * inset shadow, not a wider border, so the content does not shift when the status changes.
       */
      .question[data-status='APPROVED'] {
        box-shadow: inset 4px 0 0 var(--tpi-success);
      }

      .question[data-status='DISCARDED'] {
        box-shadow: inset 4px 0 0 var(--tpi-danger);
      }

      .header {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.5rem 0.75rem;
      }

      .select {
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

      .statement,
      .guide {
        margin: 0;
        white-space: pre-wrap;
        color: var(--tpi-text);
      }

      .options {
        margin: 0;
        padding-inline-start: 1.5rem;
      }

      .options .correct {
        font-weight: 600;
      }

      .source-block {
        display: grid;
        justify-items: start;
        gap: var(--space-1);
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
        justify-content: flex-end;
        gap: 0.5rem;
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
  protected readonly statusTones = REVIEW_STATUS_TONES;
  protected readonly trueFalseOptions = computed(() =>
    TRUE_FALSE_OPTIONS.map(option => ({ ...option, label: this.t(option.label) })),
  );
  protected readonly optionIndexes = Array.from({ length: MULTIPLE_CHOICE_OPTIONS }, (_, i) => i);

  protected readonly editing = signal(false);
  /** Whether the discard confirmation is open; discarding keeps the question out of the bank. */
  protected readonly confirmingDiscard = signal(false);
  /** Whether the regeneration confirmation is open: it replaces the question and spends a try. */
  protected readonly confirmingRegenerate = signal(false);

  /**
   * The question as it was when an edit was sent. The page replaces the question only once the edit
   * is saved, so a new question closes the edit; a failure leaves it open with what was written.
   */
  private sentFrom: DraftQuestion | null = null;

  constructor() {
    effect(() => {
      const question = this.question();
      untracked(() => {
        if (this.sentFrom !== null && question !== this.sentFrom) {
          this.sentFrom = null;
          this.editing.set(false);
        }
      });
    });
  }

  /** The edition in progress; it restarts from the question each time it changes. */
  protected readonly draft = linkedSignal<DraftQuestion, DraftQuestionForm>({
    source: this.question,
    computation: question => editOf(question),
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
    this.sentFrom = null;
    this.editing.set(false);
  }

  /** Sends the edit and keeps it open until the page saves it (see the constructor). */
  protected saveEdit(): void {
    this.triedToSave.set(true);
    if (this.editErrors().length > 0) {
      return;
    }
    this.sentFrom = this.question();
    this.action.emit({ kind: 'edit', edit: toQuestionEdit(this.question().type, this.draft()) });
  }
}
