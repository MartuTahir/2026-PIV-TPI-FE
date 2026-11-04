import { LowerCasePipe, NgTemplateOutlet } from '@angular/common';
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
  untracked,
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
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { StatusFamily, statusView } from '../../../../../core/ui/status/status-tone';
import { TheoryTranslate } from '../../data-access/theory-translate';

import {
  DraftQuestionForm,
  choiceShapeOf,
  correctIndexesOf,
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
    NgTemplateOutlet,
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
    GenericTextarea,
  ],
  template: `
    @let q = question();
    <article
      class="question"
      [class.contained]="contained()"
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
      </header>

      <div
        class="body"
        [class.contained]="contained()"
        [attr.tabindex]="contained() ? 0 : null"
        [attr.role]="contained() ? 'group' : null"
        [attr.aria-label]="
          contained() ? ('theoretical.draftQuestion.question' | t: { number: q.position }) : null
        "
      >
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
                @for (index of optionIndexes(); track index) {
                  <generic-input
                    [label]="'theoretical.draftQuestion.option' | t: { number: index + 1 }"
                    [value]="draft().options?.[index] ?? ''"
                    (valueChange)="setOption(index, $event)"
                  />
                }
                @if (draft().correctOptionIndexes; as marked) {
                  <fieldset class="correct-options">
                    <legend>
                      {{
                        'theoretical.draftQuestion.correctOptions' | t: { count: shape().correct }
                      }}
                    </legend>
                    @for (choice of optionChoices(); track choice.value; let index = $index) {
                      <generic-checkbox
                        [label]="choice.label"
                        [checked]="marked.includes(index)"
                        (checkedChange)="toggleCorrect(index, $event)"
                      />
                    }
                  </fieldset>
                } @else {
                  <generic-radio-group
                    [label]="'theoretical.draftQuestion.correctOption' | t"
                    [name]="'correct-' + q.id"
                    [options]="optionChoices()"
                    [value]="draft().correctOptionIndex?.toString()"
                    (valueChange)="patch({ correctOptionIndex: toIndex($event) })"
                  />
                }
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
              <generic-button variant="ghost" size="sm" [disabled]="busy()" (click)="cancelEdit()">
                {{ 'theoretical.draftQuestion.cancel' | t }}
              </generic-button>
              <generic-button variant="primary" size="sm" [disabled]="busy()" (click)="saveEdit()">
                {{
                  (busy() ? 'theoretical.draftQuestion.saving' : 'theoretical.draftQuestion.save')
                    | t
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
                    <li class="option" [class.correct]="correctIndexes().includes($index)">
                      <span class="letter" aria-hidden="true">{{ letter($index) }}</span>
                      <span class="option-text">{{ option }}</span>
                      @if (correctIndexes().includes($index)) {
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
                  <strong class="guide-title">
                    {{ 'theoretical.draftQuestion.expected' | t }}
                  </strong>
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

        <ng-template #sourceLine>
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
              <button
                genericButton
                type="button"
                class="source-toggle"
                variant="link"
                size="sm"
                [attr.aria-expanded]="sourceOpen()"
                [attr.aria-controls]="'source-' + q.id"
                (click)="sourceOpen.set(!sourceOpen())"
              >
                <span class="source-name">{{ source.documentName }}</span>
                <span class="source-page">
                  {{ 'theoretical.draftQuestion.sourcePage' | t: { page: source.pageNumber } }}
                </span>
              </button>
            </div>
          }
        </ng-template>

        @if ((!compact() || contained()) && q.source && sourceOpen()) {
          <blockquote class="source" [id]="'source-' + q.id">{{ q.source.text }}</blockquote>
        }
        @if (!compact() && editable() && !editing() && !regenerable()) {
          <p class="hint">{{ 'theoretical.draftQuestion.limit' | t }}</p>
        }
      </div>

      @if (compact()) {
        <footer class="footer">
          <!-- In the grid an approved card keeps the rows of the others, so a row of cards lines up. -->
          @if (contained()) {
            <ng-container [ngTemplateOutlet]="sourceLine" />
          }
          <div class="actions">
            <generic-button
              variant="ghost"
              size="sm"
              [ariaLabel]="'theoretical.draftQuestion.undoApproval' | t: { number: q.position }"
              [disabled]="busy()"
              (click)="action.emit({ kind: 'review', status: 'PENDING' })"
            >
              {{ 'theoretical.draftQuestion.undo' | t }}
            </generic-button>
          </div>
        </footer>
      }

      @if (!compact() && (q.source || (editable() && !editing()))) {
        <footer class="footer">
          <ng-container [ngTemplateOutlet]="sourceLine" />
          @if (editable() && !editing()) {
            <div class="actions">
              <!-- In a narrow card it waits in the menu, unless there is no menu to wait in. -->
              @if (!contained() || q.generationFailed) {
                <generic-button
                  variant="ghost"
                  size="sm"
                  [disabled]="busy() || !regenerable()"
                  (click)="action.emit({ kind: 'regenerate' })"
                >
                  {{ regenerateLabel() }}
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
                <!-- In a narrow card the short text keeps the actions in one line; its name stays whole. -->
                <generic-button
                  variant="ghost"
                  size="sm"
                  [ariaLabel]="contained() ? ('theoretical.draftQuestion.pending' | t) : ''"
                  [disabled]="busy()"
                  (click)="action.emit({ kind: 'review', status: 'PENDING' })"
                >
                  {{
                    (contained()
                      ? 'theoretical.draftQuestion.undo'
                      : 'theoretical.draftQuestion.pending'
                    ) | t
                  }}
                </generic-button>
              }
              @if (q.reviewStatus !== 'APPROVED') {
                <!-- TODO(ui-kit#346): the kit has no outlined success button or an icon input. -->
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
              @if (!q.generationFailed) {
                <generic-dropdown
                  iconOnly
                  align="right"
                  [label]="'theoretical.draftQuestion.moreActions' | t: { number: q.position }"
                  [items]="menuItems()"
                  [disabled]="busy()"
                  (itemSelect)="onMenuSelect($event)"
                />
              }
            </div>
          }
        </footer>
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
      :host {
        display: block;
        height: 100%;
      }

      /* A word without spaces wraps inside the card, instead of pushing the whole list wider. */
      .question {
        display: flex;
        flex-direction: column;
        box-sizing: border-box;
        min-width: 0;
        overflow-wrap: anywhere;
        height: 100%;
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

      /*
       * Only the box: the kit has no hidden label, and the text stays as the name of the control.
       * Clipped with room for the focus ring, which the gap of the kit keeps clear of the text.
       */
      .select {
        flex: none;
        width: 20px;
        height: 22px;
        margin-inline-start: auto;
        overflow: clip;
        overflow-clip-margin: 6px;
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

      .correct-options {
        display: grid;
        gap: var(--space-2);
        margin: 0;
        padding: 0;
        border: 0;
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
      .body {
        display: flex;
        flex-direction: column;
        gap: var(--space-3);
      }

      .body.contained {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding-inline-end: var(--space-1);
      }

      /* The card clips what goes past it, so the focus is drawn inside (WCAG 2.4.7). */
      .body.contained:focus-visible {
        outline: 2px solid var(--tpi-primary);
        outline-offset: -2px;
      }

      /* Pinned to the bottom, so the actions of a row of the grid line up. */
      .footer {
        margin-block-start: auto;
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

      /*
       * The same order in every card of the grid: number, status and check on top, what it is
       * under them, the source in one line and the actions in another.
       */
      .question.contained .header {
        flex-wrap: wrap;
      }

      .question.contained .meta {
        order: 1;
        flex-basis: 100%;
      }

      /* Held to the width of the card: a long file name is cut instead of pushing the actions out. */
      .question.contained .footer {
        flex-direction: column;
        flex-wrap: nowrap;
        align-items: stretch;
        box-sizing: border-box;
        width: 100%;
        min-width: 0;
      }

      .question.contained .source-line {
        flex: none;
        flex-wrap: nowrap;
        overflow: hidden;
        max-width: 100%;
      }

      .question.contained .source-line > generic-icon {
        flex: none;
      }

      .question.contained .source-toggle {
        display: flex;
        flex: 0 1 auto;
        min-width: 0;
        max-width: 100%;
        white-space: nowrap;
      }

      /* Only the name gives way: the page is what the professor looks for in the document. */
      .question.contained .source-name {
        overflow: hidden;
        min-width: 0;
        text-overflow: ellipsis;
      }

      .question.contained .source-page {
        flex: none;
        margin-inline-start: var(--space-1);
      }

      .question.contained .actions {
        flex-wrap: nowrap;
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
  /** In a card of a fixed size: the content scrolls, between the title and the actions. */
  readonly contained = input(false);
  /** Whether the fragment of the material is shown; folded by default, so it stays a footnote. */
  protected readonly sourceOpen = signal(false);

  /** Whether the question can be picked for an action on several at once. */
  readonly selectable = input(false);
  /** Whether the question is picked. */
  readonly selected = model(false);
  /** The professor asked to review, edit or regenerate the question. */
  readonly action = output<DraftQuestionAction>();

  protected readonly typeLabels = GENERATED_QUESTION_TYPE_LABELS;
  protected readonly difficultyLabels = GENERATED_QUESTION_DIFFICULTY_LABELS;
  protected readonly statusLabels = REVIEW_STATUS_LABELS;
  protected readonly trueFalseOptions = computed(() =>
    TRUE_FALSE_OPTIONS.map(option => ({ ...option, label: this.t(option.label) })),
  );
  /** The options and right answers the request asked for; an edition keeps them. */
  protected readonly shape = computed(() => choiceShapeOf(this.question()));
  protected readonly correctIndexes = computed(() => correctIndexesOf(this.question()));
  protected readonly optionIndexes = computed(() =>
    Array.from({ length: this.shape().options }, (_, i) => i),
  );

  /** Whether the last "Guardar" of the edition was sent; the page answers by updating `question`. */
  private readonly editSent = signal(false);
  /**
   * Whether the edition is open. A sent edition stays open, with its text, until the page gives
   * back the saved question: a failed save keeps what the professor wrote so they can retry.
   */
  protected readonly editing = linkedSignal<DraftQuestion, boolean>({
    source: this.question,
    computation: (_question, previous) =>
      (previous?.value ?? false) && !untracked(() => this.editSent()),
  });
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
    this.triedToSave()
      ? validateQuestionEdit(this.question().type, this.draft(), this.t, this.shape())
      : [],
  );

  protected readonly approvable = computed(() => canApproveQuestion(this.question()));

  protected readonly regenerable = computed(() => canRegenerate(this.question()));

  protected readonly regenerateLabel = computed(() => {
    if (this.busy()) {
      return this.t('theoretical.draftQuestion.working');
    }
    return this.t('theoretical.draftQuestion.regenerate');
  });

  /** What does not need to be at hand on every card: editing and, in a narrow card, regenerating. */
  protected readonly menuItems = computed<GenericMenuItem[]>(() => [
    { id: 'edit', label: this.t('theoretical.draftQuestion.edit') },
    ...(this.contained()
      ? [
          {
            id: 'regenerate',
            label: this.regenerateLabel(),
            disabled: !this.regenerable(),
          },
        ]
      : []),
  ]);

  protected onMenuSelect(item: GenericMenuItem): void {
    if (item.id === 'regenerate') {
      this.action.emit({ kind: 'regenerate' });
      return;
    }
    this.startEdit();
  }

  /** The letter of an option, as the student sees it. */
  protected letter(index: number): string {
    return String.fromCodePoint('A'.codePointAt(0)! + index);
  }

  protected readonly optionChoices = computed<GenericRadioOption[]>(() =>
    this.optionIndexes().map(index => {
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

  protected toggleCorrect(index: number, checked: boolean): void {
    const marked = (this.draft().correctOptionIndexes ?? []).filter(other => other !== index);
    this.patch({
      correctOptionIndexes: checked ? [...marked, index].sort((a, b) => a - b) : marked,
    });
  }

  protected setOption(index: number, text: string): void {
    const options = [...(this.draft().options ?? [])];
    while (options.length < this.shape().options) {
      options.push('');
    }
    options[index] = text;
    this.patch({ options });
  }

  protected startEdit(): void {
    this.draft.set(editOf(this.question()));
    this.triedToSave.set(false);
    this.editSent.set(false);
    this.editing.set(true);
  }

  protected cancelEdit(): void {
    this.editSent.set(false);
    this.editing.set(false);
  }

  protected saveEdit(): void {
    this.triedToSave.set(true);
    if (this.editErrors().length > 0) {
      return;
    }
    // It closes when the saved question comes back (see `editing`), not before the page answers.
    this.editSent.set(true);
    this.action.emit({ kind: 'edit', edit: toQuestionEdit(this.question().type, this.draft()) });
  }
}
