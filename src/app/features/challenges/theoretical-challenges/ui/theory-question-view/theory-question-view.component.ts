import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import {
  GenericBadge,
  GenericCard,
  GenericChoiceOption,
  GenericInput,
  GenericMultipleChoice,
  GenericRadioGroup,
  GenericRadioOption,
  GenericSelect,
  GenericSelectOption,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import {
  StatementTextPipe,
  StatementViewComponent,
} from '../statement-view/statement-view.component';
import { DEFAULT_GRADE_SCALE, GradeScale, formatInScale } from '../../data-access/grade-scale';
import { TheoryItemType, theoryItemTypeLabel } from '../../data-access/theory-bank.models';
import {
  CalculatedStudentPayload,
  formatCalculatedOption,
  formatCalculatedValue,
  ClozePayloadView,
  ClozeSegment,
  MatchingPayload,
  MissingWordGap,
  MissingWordPayload,
  MissingWordSegment,
  MultipleChoicePayload,
  OpenAnswerPayload,
  OrderingPayload,
  splitClozeSegments,
  splitMissingWordText,
} from './theory-question-view.models';

/**
 * Read-only view of one theory question, laid out the same way for every
 * question type. Reused by the professor's preview (HU60 CA4) and, later, by
 * the student's solving screen: it never receives a correction key, so it is
 * structurally unable to reveal one.
 */
@Component({
  selector: 'app-theory-question-view',
  imports: [
    GenericBadge,
    GenericCard,
    GenericInput,
    GenericMultipleChoice,
    GenericRadioGroup,
    GenericSelect,
    GenericTextarea,
    StatementTextPipe,
    StatementViewComponent,
    TPipe,
  ],
  template: `
    <generic-card padding="md">
      <header class="question-header">
        <app-statement-view class="question-statement" [statement]="statement()" />
        <div class="question-meta">
          <generic-badge tone="primary" appearance="outline" size="sm">
            {{ typeLabel() }}
          </generic-badge>
          @if (pointsLabel(); as label) {
            <generic-badge tone="gold" appearance="outline" size="sm">
              {{ 'theoryQuestion.points' | t: { points: label } }}
            </generic-badge>
          }
        </div>
      </header>

      @switch (type()) {
        @case ('MULTIPLE_CHOICE') {
          @if (!hideChoices()) {
            <!-- The statement only names the group for assistive technology: the header shows it. -->
            <generic-multiple-choice
              class="named-choice"
              [question]="statement() | statementText"
              [options]="multipleChoiceOptions()"
              [disabled]="true"
            />
          }
        }
        @case ('TRUE_FALSE') {
          <generic-radio-group
            class="named-choice"
            name="true-false"
            [label]="statement() | statementText"
            [options]="trueFalseOptions()"
          />
        }
        @case ('SHORT_ANSWER') {
          <generic-input [placeholder]="'theoryQuestion.viewShort' | t" [disabled]="true" />
        }
        @case ('NUMERIC') {
          <generic-input
            type="number"
            [placeholder]="'theoryQuestion.viewNumeric' | t"
            [disabled]="true"
          />
        }
        @case ('OPEN_ANSWER') {
          @if (openInstructions()) {
            <p class="open-answer-instructions">{{ openInstructions() }}</p>
          }
          <generic-textarea
            [placeholder]="'theoryQuestion.viewOpen' | t"
            [rows]="4"
            [disabled]="true"
          />
        }
        @case ('ORDERING') {
          <ol class="ordering-list">
            @for (item of orderingItems(); track item) {
              <li>{{ item }}</li>
            }
          </ol>
        }
        @case ('MATCHING') {
          <div class="matching-columns">
            <ul class="matching-column">
              @for (item of matchingLeft(); track item) {
                <li>{{ item }}</li>
              }
            </ul>
            <ul class="matching-column">
              @for (item of matchingRight(); track item) {
                <li>{{ item }}</li>
              }
            </ul>
          </div>
        }
        @case ('RANDOM_MATCHING') {
          <div class="matching-columns">
            <ul class="matching-column">
              @for (item of matchingLeft(); track item) {
                <li>{{ item }}</li>
              }
            </ul>
            <ul class="matching-column">
              @for (item of matchingRight(); track item) {
                <li>{{ item }}</li>
              }
            </ul>
          </div>
        }
        @case ('MISSING_WORD') {
          <p class="missing-word-text">
            @for (segment of missingWordSegments(); track $index; let gapIndex = $index) {
              {{ segment.textBefore }}
              @if (segment.gap; as gap) {
                <generic-select
                  [ariaLabel]="'theoryQuestion.gap' | t: { n: gapIndex + 1 }"
                  [options]="gapOptions(gap)"
                  [disabled]="true"
                />
              }
            }
          </p>
        }
        @case ('CLOZE') {
          <p class="cloze-text">
            @for (segment of clozeSegments(); track $index) {
              <span>{{ segment.textBefore }}</span>
              @if (segment.blankIndex !== undefined) {
                @switch (segment.blank?.type) {
                  @case ('MULTIPLE_CHOICE') {
                    <generic-select
                      class="cloze-blank"
                      [ariaLabel]="'theoryQuestion.gap' | t: { n: segment.blankIndex + 1 }"
                      [options]="clozeChoiceOptions(segment)"
                      [disabled]="true"
                    />
                  }
                  @case ('TRUE_FALSE') {
                    <generic-select
                      class="cloze-blank"
                      [ariaLabel]="'theoryQuestion.gap' | t: { n: segment.blankIndex + 1 }"
                      [options]="trueFalseSelectOptions()"
                      [disabled]="true"
                    />
                  }
                  @case ('SHORT_ANSWER') {
                    <generic-input
                      class="cloze-blank"
                      [attr.aria-label]="'theoryQuestion.gap' | t: { n: segment.blankIndex + 1 }"
                      [placeholder]="'theoryQuestion.viewShort' | t"
                      [disabled]="true"
                    />
                  }
                  @case ('NUMERIC') {
                    <generic-input
                      class="cloze-blank cloze-number"
                      [attr.aria-label]="'theoryQuestion.gap' | t: { n: segment.blankIndex + 1 }"
                      type="number"
                      [placeholder]="'theoryQuestion.number' | t"
                      [disabled]="true"
                    />
                  }
                  @default {
                    <span class="cloze-unavailable">{{ 'theoryQuestion.gapUnavailable' | t }}</span>
                  }
                }
              }
            }
          </p>
        }
      }

      @if (isCalculated()) {
        @if (calculatedValues().length > 0) {
          <div class="calculated-values">
            @for (value of calculatedValues(); track value.name) {
              <generic-badge tone="primary" appearance="outline" size="sm">
                {{ value.name }} = {{ value.text }}
              </generic-badge>
            }
          </div>
        } @else if (calculatedRanges().length > 0) {
          <div class="calculated-values">
            @for (range of calculatedRanges(); track range) {
              <generic-badge tone="primary" appearance="outline" size="sm">
                {{ range }}
              </generic-badge>
            }
          </div>
        }

        @if (type() === 'CALCULATED_MULTIPLE_CHOICE') {
          <generic-multiple-choice
            class="named-choice"
            [question]="statement() | statementText"
            [options]="calculatedOptions()"
            [disabled]="true"
          />
        } @else {
          <generic-input
            type="number"
            [placeholder]="'theoryQuestion.viewNumeric' | t"
            [disabled]="true"
          />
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

      /* The statement only names the group for assistive technology: the header shows it. */
      :host ::ng-deep .named-choice .question,
      :host ::ng-deep generic-multiple-choice .question,
      :host ::ng-deep generic-multiple-choice p.question,
      :host ::ng-deep .named-choice legend {
        position: absolute !important;
        width: 1px !important;
        height: 1px !important;
        padding: 0 !important;
        margin: -1px !important;
        overflow: hidden !important;
        clip: rect(0, 0, 0, 0) !important;
        white-space: nowrap !important;
        border: 0 !important;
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

      .matching-columns {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 1rem;
      }

      .matching-column {
        display: grid;
        gap: 0.5rem;
        margin: 0;
        padding: 0;
        list-style: none;
      }

      .matching-column li {
        padding: 0.5rem 0.75rem;
        border: 1px solid var(--tpi-border, #e5e7eb);
        border-radius: var(--tpi-radius-md);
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

      /* The blank reads as one sentence: text and controls share the line, and each control is narrow. */
      .cloze-text {
        line-height: 2.2;
      }

      /* The kit's select and input are full-width blocks; here they sit in the text, at their own width. */
      .cloze-text .cloze-blank {
        display: inline-block;
        width: 14ch;
        max-width: 100%;
        vertical-align: middle;
      }

      .cloze-text .cloze-blank.cloze-number {
        width: 11ch;
      }

      .cloze-unavailable {
        color: var(--tpi-muted, #6b7280);
        font-style: italic;
      }

      .calculated-values {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        margin-bottom: 0.75rem;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TheoryQuestionViewComponent {
  private readonly i18n = inject(I18nPort);

  /** The question statement. */
  readonly statement = input.required<string>();

  /** The question type: picks which read-only layout to render. */
  readonly type = input.required<TheoryItemType>();

  /**
   * The question data; its shape depends on {@link type}. Deliberately not
   * `criterion`: this component never receives a correction key.
   */
  readonly payload = input.required<unknown>();

  /** How much the question is worth on 100, when it belongs to a composed content. */
  readonly points = input<number>();

  /** The scale of the content, to show the points in it (HU71). */
  readonly gradeScale = input<GradeScale>(DEFAULT_GRADE_SCALE);

  /** Whether to hide un-marked choice controls when review options are rendered below. */
  readonly hideChoices = input(false);

  /** The points in the scale of the content, or null when there are none to show. */
  protected readonly pointsLabel = computed(() => {
    const points = this.points();
    return points ? formatInScale(points, this.gradeScale()) : null;
  });

  /** User-facing label of {@link type}. */
  protected readonly typeLabel = computed(() => {
    this.i18n.lang();
    return theoryItemTypeLabel(this.i18n, this.type());
  });

  /** Options of a `MULTIPLE_CHOICE` question, mapped to the shared choice shape. */
  protected readonly multipleChoiceOptions = computed<GenericChoiceOption[]>(() => {
    const payload = this.payload() as MultipleChoicePayload;
    return (payload.options ?? []).map((label, index) => ({ id: String(index), label }));
  });

  /** The two disabled options every `TRUE_FALSE` question offers. */
  protected readonly trueFalseOptions = computed((): GenericRadioOption[] =>
    this.booleanChoices().map(option => ({ ...option, disabled: true })),
  );

  /** True and false, worded in the active language. */
  private readonly booleanChoices = computed(() => {
    this.i18n.lang();
    return [
      { value: 'true', label: this.i18n.t('theoryQuestion.true') },
      { value: 'false', label: this.i18n.t('theoryQuestion.false') },
    ];
  });

  /** Instructions of an `OPEN_ANSWER` question (HU13). The rubric is not in the payload. */
  protected readonly openInstructions = computed(
    () => (this.payload() as Partial<OpenAnswerPayload> | null)?.instructions ?? '',
  );

  /** Elements of an `ORDERING` question, in the order the payload gives them. */
  protected readonly orderingItems = computed<string[]>(
    () => (this.payload() as OrderingPayload).items ?? [],
  );

  /** Left column of a `MATCHING` or `RANDOM_MATCHING` question. */
  protected readonly matchingLeft = computed<string[]>(
    () => (this.payload() as MatchingPayload).left ?? [],
  );

  /** Right column of a `MATCHING` or `RANDOM_MATCHING` question. */
  protected readonly matchingRight = computed<string[]>(
    () => (this.payload() as MatchingPayload).right ?? [],
  );

  /** The `MISSING_WORD` text, split around its markers and zipped with its gaps. */
  protected readonly missingWordSegments = computed<MissingWordSegment[]>(() => {
    const payload = this.payload() as MissingWordPayload;
    return splitMissingWordText(payload.text ?? '', payload.gaps ?? []);
  });

  /** The `CLOZE` text split around its blanks, each chunk with the blank after it (HU40). */
  protected readonly clozeSegments = computed<ClozeSegment[]>(() => {
    const payload = this.payload() as ClozePayloadView | null;
    return splitClozeSegments(payload?.text ?? '', payload?.blanks ?? []);
  });

  /** The two options of a `TRUE_FALSE` blank, as a select needs them. */
  protected readonly trueFalseSelectOptions = computed((): GenericSelectOption[] =>
    this.booleanChoices(),
  );

  /**
   * Options of a `MULTIPLE_CHOICE` blank of a `CLOZE` question, identified by their index.
   * @param segment the chunk whose blank the options belong to
   * @returns select options, empty when the blank has none
   */
  protected clozeChoiceOptions(segment: ClozeSegment): GenericSelectOption[] {
    return (segment.blank?.payload?.options ?? []).map((label, index) => ({
      value: String(index),
      label,
    }));
  }

  /** Whether the question is one of the calculated types (HU38). */
  protected readonly isCalculated = computed(() => this.type().startsWith('CALCULATED'));

  /** The values drawn for this attempt, as `name = value` chips. Absent in the bank. */
  protected readonly calculatedValues = computed(() =>
    Object.entries((this.payload() as CalculatedStudentPayload | null)?.values ?? {}).map(
      ([name, value]) => ({ name, text: formatCalculatedValue(value) }),
    ),
  );

  /** The range of each variable, as `name entre min y max`, when no value is drawn yet (the bank). */
  protected readonly calculatedRanges = computed(() => {
    const variables =
      (this.payload() as { variables?: { name: string; min: number; max: number }[] } | null)
        ?.variables ?? [];
    return variables.map(
      variable =>
        `${variable.name} entre ${formatCalculatedValue(variable.min)} y ${formatCalculatedValue(variable.max)}`,
    );
  });

  /** Options of a `CALCULATED_MULTIPLE_CHOICE` question, two decimals each, in the order to show. */
  protected readonly calculatedOptions = computed<GenericChoiceOption[]>(() =>
    ((this.payload() as CalculatedStudentPayload | null)?.options ?? []).map((value, index) => ({
      id: String(index),
      label: formatCalculatedOption(value),
    })),
  );

  /**
   * Options of one `MISSING_WORD` gap, mapped to the shared select shape.
   * @param gap the gap to render
   * @returns its options, as a select would need them
   */
  protected gapOptions(gap: MissingWordGap): GenericSelectOption[] {
    return gap.options.map(label => ({ value: label, label }));
  }
}
