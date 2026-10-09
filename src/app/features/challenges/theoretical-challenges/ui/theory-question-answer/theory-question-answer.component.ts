import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericCheckbox,
  GenericChoiceOption,
  GenericInput,
  GenericMultipleChoice,
  GenericRadioGroup,
  GenericRadioOption,
  GenericSelect,
  GenericSelectOption,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { DEFAULT_GRADE_SCALE, GradeScale, formatInScale } from '../../data-access/grade-scale';
import { THEORY_ITEM_TYPE_LABELS, TheoryItemType } from '../../data-access/theory-bank.models';
import {
  MatchingPayload,
  MissingWordPayload,
  MissingWordSegment,
  MultipleChoicePayload,
  OpenAnswerPayload,
  OrderingPayload,
  splitMissingWordText,
} from '../theory-question-view/theory-question-view.models';
import {
  currentOrder,
  isAnswerable,
  matchedRight,
  move,
  responseField,
  selectedIndexes,
  withGap,
  withPair,
} from './theory-question-answer.models';

/** The two options a `TRUE_FALSE` question offers. */
const TRUE_FALSE_OPTIONS: GenericRadioOption[] = [
  { value: 'true', label: 'Verdadero' },
  { value: 'false', label: 'Falso' },
];

/**
 * One theory question the student answers (HU61, HU70 #3473). The answer is a two-way
 * `response` model already in the shape the backend corrector reads, so the
 * page only stores and sends it. Like the preview, it never receives the key.
 */
@Component({
  selector: 'app-theory-question-answer',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericCheckbox,
    GenericInput,
    GenericMultipleChoice,
    GenericRadioGroup,
    GenericSelect,
    GenericTextarea,
  ],
  template: `
    <generic-card padding="md">
      <header class="question-header">
        <p class="question-statement">{{ index() }}. {{ statement() }}</p>
        <div class="question-meta">
          <generic-badge tone="cyan" appearance="outline" size="sm">
            {{ typeLabel() }}
          </generic-badge>
          <generic-badge tone="gold" appearance="outline" size="sm">
            {{ pointsLabel() }} pts
          </generic-badge>
        </div>
      </header>

      @if (!answerable()) {
        <generic-callout tone="gold" title="Tipo de pregunta sin respuesta en este front">
          <p>Todavia no se puede responder una pregunta de tipo {{ type() }} desde aca.</p>
        </generic-callout>
      } @else {
        @switch (type()) {
          @case ('MULTIPLE_CHOICE') {
            <!-- El enunciado ya esta en el encabezado de la tarjeta. -->
            @if (isMultipleAnswers()) {
              <div class="multiple-choice-checkboxes">
                @for (opt of choiceOptions(); track opt.id) {
                  <div class="checkbox-option-row">
                    <generic-checkbox
                      [label]="opt.label"
                      [disabled]="disabled()"
                      [checked]="isOptionChecked(+opt.id)"
                      (checkedChange)="toggleOption(+opt.id, $event)"
                    />
                  </div>
                }
              </div>
            } @else {
              <generic-multiple-choice
                question=""
                [options]="choiceOptions()"
                [disabled]="disabled()"
                [value]="selectedChoice()"
                (valueChange)="chooseOption($event)"
              />
            }
          }
          @case ('TRUE_FALSE') {
            <generic-radio-group
              [name]="'tf-' + index()"
              [options]="trueFalseOptions()"
              [value]="trueFalseValue()"
              (valueChange)="chooseTrueFalse($event)"
            />
          }
          @case ('SHORT_ANSWER') {
            <generic-input
              placeholder="Tu respuesta"
              [disabled]="disabled()"
              [value]="textValue('answer')"
              (valueChange)="response.set({ answer: $event })"
            />
          }
          @case ('OPEN_ANSWER') {
            @if (openInstructions()) {
              <p class="open-answer-instructions">{{ openInstructions() }}</p>
            }
            <generic-textarea
              placeholder="Escribí tu respuesta"
              [rows]="6"
              [disabled]="disabled()"
              [value]="textValue('answer')"
              (valueChange)="setOpenAnswer($event)"
            />
          }
          @case ('NUMERIC') {
            <generic-input
              type="number"
              placeholder="Tu respuesta numerica"
              [disabled]="disabled()"
              [value]="textValue('value')"
              (valueChange)="setNumber($event)"
            />
          }
          @case ('ORDERING') {
            <ol class="ordering-list">
              @for (item of order(); track item; let position = $index) {
                <li class="ordering-row">
                  <span>{{ item }}</span>
                  @if (!disabled()) {
                    <span class="ordering-actions">
                      <generic-button
                        variant="ghost"
                        size="sm"
                        [disabled]="position === 0"
                        (click)="reorder(position, position - 1)"
                      >
                        Subir
                      </generic-button>
                      <generic-button
                        variant="ghost"
                        size="sm"
                        [disabled]="position === order().length - 1"
                        (click)="reorder(position, position + 1)"
                      >
                        Bajar
                      </generic-button>
                    </span>
                  }
                </li>
              }
            </ol>
          }
          @case ('MISSING_WORD') {
            <p class="missing-word-text">
              @for (segment of missingWordSegments(); track $index; let gapIndex = $index) {
                {{ segment.textBefore }}
                @if (segment.gap; as gap) {
                  <generic-select
                    placeholder="Elegi"
                    [options]="indexedOptions(gap.options)"
                    [disabled]="disabled()"
                    [value]="gapValue(gapIndex)"
                    (valueChange)="chooseGap(gapIndex, $event)"
                  />
                }
              }
            </p>
          }
          @default {
            <!-- MATCHING y RANDOM_MATCHING: un desplegable de la derecha por cada elemento de la izquierda. -->
            <div class="matching-rows">
              @for (left of matchingLeft(); track left) {
                <div class="matching-row">
                  <span>{{ left }}</span>
                  <generic-select
                    placeholder="Elegi el par"
                    [options]="rightOptions()"
                    [disabled]="disabled()"
                    [value]="rightFor(left)"
                    (valueChange)="pair(left, $event)"
                  />
                </div>
              }
            </div>
          }
        }
      }
    </generic-card>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .question-header {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: flex-start;
        gap: 0.75rem;
        margin-bottom: 1rem;
      }

      .question-statement {
        margin: 0;
        font-weight: 600;
      }

      .question-meta {
        display: flex;
        gap: 0.5rem;
        flex-shrink: 0;
      }

      .ordering-list {
        display: grid;
        gap: 0.5rem;
        margin: 0;
        padding-left: 1.25rem;
      }

      .ordering-row,
      .matching-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 0.75rem;
      }

      .ordering-actions {
        display: flex;
        gap: 0.25rem;
      }

      .matching-rows {
        display: grid;
        gap: 0.75rem;
      }

      .missing-word-text {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.5rem;
      }

      .open-answer-instructions {
        margin: 0 0 0.75rem;
        white-space: pre-line;
      }

      .multiple-choice-checkboxes {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
      }

      .checkbox-option-row {
        padding: 0.25rem 0;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TheoryQuestionAnswerComponent {
  /** Position of the question in the attempt, from 1. */
  readonly index = input.required<number>();

  /** The question statement. */
  readonly statement = input.required<string>();

  /** The question type, as the backend sends it. */
  readonly type = input.required<string>();

  /** The question data, without correction key. */
  readonly payload = input.required<unknown>();

  /** How much the question is worth, on 100. */
  readonly points = input.required<number>();

  /** The scale of the content, to show the points in it (HU71). */
  readonly gradeScale = input<GradeScale>(DEFAULT_GRADE_SCALE);

  /** True once the attempt was submitted: the answer can no longer change. */
  readonly disabled = input(false);

  /** The answer, in the shape the backend corrector reads; undefined until answered. */
  readonly response = model<unknown>();

  /** Whether this front has an input for {@link type}. */
  protected readonly answerable = computed(() => isAnswerable(this.type()));

  /** User-facing label of {@link type}. */
  protected readonly typeLabel = computed(
    () => THEORY_ITEM_TYPE_LABELS[this.type() as TheoryItemType] ?? this.type(),
  );

  /** The points in the scale of the content, e.g. "2,50" for 25 on a scale of 10. */
  protected readonly pointsLabel = computed(() => formatInScale(this.points(), this.gradeScale()));

  /** `MULTIPLE_CHOICE` options, identified by their index. */
  protected readonly choiceOptions = computed<GenericChoiceOption[]>(() =>
    ((this.payload() as MultipleChoicePayload).options ?? []).map((label, index) => ({
      id: String(index),
      label,
    })),
  );

  /** Whether the multiple choice question accepts multiple answers (HU70 #3473). */
  protected readonly isMultipleAnswers = computed(() => {
    const payload = this.payload() as MultipleChoicePayload;
    return Boolean(payload?.multipleAnswers);
  });

  /** The chosen `MULTIPLE_CHOICE` option id, or null. */
  protected readonly selectedChoice = computed<string | null>(() => {
    const selected = responseField(this.response(), 'selectedIndex');
    if (typeof selected === 'number') {
      return String(selected);
    }
    const indexes = responseField(this.response(), 'selectedIndexes');
    if (Array.isArray(indexes) && indexes.length > 0 && typeof indexes[0] === 'number') {
      return String(indexes[0]);
    }
    return null;
  });

  /**
   * Tells whether an option index is currently checked in multiple-answers mode.
   * @param index the option index
   */
  protected isOptionChecked(index: number): boolean {
    return selectedIndexes(this.response()).includes(index);
  }

  protected toggleOption(index: number, checked: unknown): void {
    if (this.disabled()) {
      return;
    }
    const isChecked =
      typeof checked === 'boolean'
        ? checked
        : checked instanceof CustomEvent
          ? Boolean(checked.detail)
          : Boolean(checked);
    const current = selectedIndexes(this.response());
    const next = isChecked
      ? [...current.filter(i => i !== index), index].sort((a, b) => a - b)
      : current.filter(i => i !== index);
    this.response.set(next.length === 0 ? undefined : { selectedIndexes: next });
  }

  /** `TRUE_FALSE` options, disabled after submitting. */
  protected readonly trueFalseOptions = computed<GenericRadioOption[]>(() =>
    TRUE_FALSE_OPTIONS.map(option => ({ ...option, disabled: this.disabled() })),
  );

  /** The chosen `TRUE_FALSE` value as the radio group needs it. */
  protected readonly trueFalseValue = computed<string | undefined>(() => {
    const value = responseField(this.response(), 'value');
    return typeof value === 'boolean' ? String(value) : undefined;
  });

  /** The current `ORDERING` order. */
  protected readonly order = computed<string[]>(() =>
    currentOrder(this.response(), (this.payload() as OrderingPayload).items ?? []),
  );

  /** Left column of a matching question. */
  protected readonly matchingLeft = computed<string[]>(
    () => (this.payload() as MatchingPayload).left ?? [],
  );

  /** Right column of a matching question, as select options. */
  protected readonly rightOptions = computed<GenericSelectOption[]>(() =>
    ((this.payload() as MatchingPayload).right ?? []).map(right => ({
      value: right,
      label: right,
    })),
  );

  /** The `MISSING_WORD` text, split around its gaps. */
  protected readonly missingWordSegments = computed<MissingWordSegment[]>(() => {
    const payload = this.payload() as MissingWordPayload;
    return splitMissingWordText(payload.text ?? '', payload.gaps ?? []);
  });

  /**
   * A text field of the response, as an input needs it.
   * @param key the field
   * @returns its value as text, or ''
   */
  protected textValue(key: string): string {
    const value = responseField(this.response(), key);
    return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  }

  /** The instructions of an `OPEN_ANSWER` question (HU13); its rubric never gets here. */
  protected readonly openInstructions = computed(
    () => (this.payload() as Partial<OpenAnswerPayload> | null)?.instructions ?? '',
  );

  /**
   * Sets an `OPEN_ANSWER` text. Only blanks count as not answered: the text is
   * kept as typed, because a professor reads it.
   * @param text what the student typed
   */
  protected setOpenAnswer(text: string): void {
    this.response.set(text.trim() === '' ? undefined : { answer: text });
  }

  /**
   * Chooses a `MULTIPLE_CHOICE` option.
   * @param id the option id, its index as text
   */
  protected chooseOption(id: string | null): void {
    this.response.set(id === null ? undefined : { selectedIndex: Number(id) });
  }

  /**
   * Chooses true or false.
   * @param value 'true' or 'false'
   */
  protected chooseTrueFalse(value: string | undefined): void {
    if (!this.disabled() && value !== undefined) {
      this.response.set({ value: value === 'true' });
    }
  }

  /**
   * Sets a `NUMERIC` answer; an empty or invalid field clears it.
   * @param raw the typed text
   */
  protected setNumber(raw: string): void {
    const parsed = Number(raw.replace(',', '.'));
    this.response.set(
      raw.trim() === '' || !Number.isFinite(parsed) ? undefined : { value: parsed },
    );
  }

  /**
   * Moves one `ORDERING` element.
   * @param fromIndex its position
   * @param toIndex   where it goes
   */
  protected reorder(fromIndex: number, toIndex: number): void {
    this.response.set({ order: move(this.order(), fromIndex, toIndex) });
  }

  /**
   * The right element chosen for a left one.
   * @param left the left element
   * @returns the chosen right element, or ''
   */
  protected rightFor(left: string): string {
    return matchedRight(this.response(), left);
  }

  /**
   * Pairs a left element with a right one.
   * @param left  the left element
   * @param right the chosen right element
   */
  protected pair(left: string, right: string): void {
    this.response.set(withPair(this.response(), left, right));
  }

  /**
   * Options of a `MISSING_WORD` gap, identified by their index.
   * @param options the gap options
   * @returns select options
   */
  protected indexedOptions(options: readonly string[]): GenericSelectOption[] {
    return options.map((label, index) => ({ value: String(index), label }));
  }

  /**
   * The chosen option of a gap, as the select needs it.
   * @param gapIndex the gap
   * @returns the option index as text, or ''
   */
  protected gapValue(gapIndex: number): string {
    const saved = responseField(this.response(), 'selectedIndexes');
    const chosen: unknown = Array.isArray(saved) ? (saved as unknown[])[gapIndex] : undefined;
    return typeof chosen === 'number' && chosen >= 0 ? String(chosen) : '';
  }

  /**
   * Chooses the option of a gap.
   * @param gapIndex the gap
   * @param value    the option index as text
   */
  protected chooseGap(gapIndex: number, value: string): void {
    const gapCount = (this.payload() as MissingWordPayload).gaps?.length ?? 0;
    this.response.set(
      withGap(this.response(), gapCount, gapIndex, value === '' ? -1 : Number(value)),
    );
  }
}
