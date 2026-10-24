import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericInput,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';

import {
  DIFFICULTY_PERCENT_FIELD,
  GENERATED_QUESTION_DIFFICULTIES,
  GENERATED_QUESTION_DIFFICULTY_LABELS,
  GENERATED_QUESTION_TYPES,
  GENERATED_QUESTION_TYPE_LABELS,
  GeneratedQuestionDifficulty,
  GeneratedQuestionType,
  GenerationMaterialDocument,
  TYPE_PERCENT_FIELD,
} from '../../data-access/question-generator.models';
import {
  FOCUS_TOPIC_MAX_LENGTH,
  GenerationFormDocument,
  GenerationFormErrors,
  GenerationFormValue,
  INSTRUCTIONS_MAX_LENGTH,
  MAX_DOCUMENTS,
  MAX_QUESTIONS,
  MIN_QUESTIONS,
} from '../../data-access/question-generator.rules';

/**
 * Reads a number typed in a text field.
 * @param text what the professor typed
 * @returns the number, or null when the field is empty or not a number
 */
export const parseNumberField = (text: string): number | null => {
  const trimmed = text.trim();
  if (trimmed === '') {
    return null;
  }
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
};

/**
 * Adds up a split, counting an empty field as 0 so the running total stays readable.
 * @param split the percentage of each part
 * @returns the total
 */
const sumOf = (split: object): number =>
  (Object.values(split) as number[]).reduce(
    (sum, part) => sum + (Number.isNaN(part) ? 0 : part),
    0,
  );

/**
 * Form of a generation request (HU85): material, how many questions, the split
 * by type and by difficulty, and an optional focus topic and instructions.
 * Presentational: it edits the value and emits the submission; the page
 * validates, sends and shows the result.
 */
@Component({
  selector: 'app-generation-request-form',
  imports: [GenericButton, GenericCallout, GenericCheckbox, GenericInput, GenericTextarea, TPipe],
  template: `
    <form class="generation-form" novalidate (submit)="$event.preventDefault(); submitted.emit()">
      <p class="visually-hidden" role="status">{{ errorSummary() }}</p>
      <fieldset
        class="group"
        [attr.aria-describedby]="errors().documents ? 'documents-error' : null"
      >
        <legend>{{ 'theoretical.generator.form.material' | t }}</legend>
        <p class="hint">
          {{ 'theoretical.generator.form.materialHint' | t: { max: maxDocuments } }}
        </p>
        <ul class="documents">
          @for (document of material(); track document.id) {
            <li class="document">
              <generic-checkbox
                [label]="document.name"
                [description]="pagesLabel(document.pageCount)"
                [checked]="isChosen(document.id)"
                [disabled]="disabled()"
                (checkedChange)="toggleDocument(document.id, $event)"
              />
              @if (chosen(document.id); as current) {
                <div class="pages">
                  <generic-input
                    [label]="'theoretical.generator.form.pageFrom' | t: { name: document.name }"
                    inputmode="numeric"
                    [placeholder]="'1'"
                    [disabled]="disabled()"
                    [value]="pageText(current.pageFrom)"
                    (valueChange)="setPage(document.id, 'pageFrom', $event)"
                  />
                  <generic-input
                    [label]="'theoretical.generator.form.pageTo' | t: { name: document.name }"
                    inputmode="numeric"
                    [placeholder]="'' + document.pageCount"
                    [disabled]="disabled()"
                    [value]="pageText(current.pageTo)"
                    (valueChange)="setPage(document.id, 'pageTo', $event)"
                  />
                </div>
              }
            </li>
          }
        </ul>
        @if (errors().documents) {
          <p id="documents-error" class="field-error">{{ errors().documents }}</p>
        }
      </fieldset>

      <fieldset class="group">
        <legend>{{ 'theoretical.generator.form.quantity' | t }}</legend>
        <generic-input
          [label]="'theoretical.generator.form.quantityLabel' | t"
          inputmode="numeric"
          [hint]="
            'theoretical.generator.form.quantityHint' | t: { min: minQuestions, max: maxQuestions }
          "
          [error]="errors().totalQuestions ?? ''"
          [required]="true"
          [disabled]="disabled()"
          [value]="numberText(value().totalQuestions)"
          (valueChange)="setTotal($event)"
        />
      </fieldset>

      <fieldset
        class="group"
        [attr.aria-describedby]="'type-hint type-sum' + (errors().typePercent ? ' type-error' : '')"
      >
        <legend>{{ 'theoretical.generator.form.typeSplit' | t }}</legend>
        <p id="type-hint" class="hint">
          {{ 'theoretical.generator.form.typeSplitHint' | t: { count: types.length } }}
        </p>
        <div class="split">
          @for (type of types; track type) {
            <generic-input
              [label]="typeLabels[type] | t"
              inputmode="numeric"
              [disabled]="disabled()"
              [value]="numberText(typePercent(type))"
              (valueChange)="setTypePercent(type, $event)"
            />
          }
        </div>
        <p id="type-sum" class="sum" aria-live="polite">
          {{ 'theoretical.generator.form.sum' | t: { total: typeSum() } }}
        </p>
        @if (errors().typePercent) {
          <p id="type-error" class="field-error">{{ errors().typePercent }}</p>
        }
      </fieldset>

      <fieldset
        class="group"
        [attr.aria-describedby]="
          'difficulty-sum' + (errors().difficultyPercent ? ' difficulty-error' : '')
        "
      >
        <legend>{{ 'theoretical.generator.form.difficultySplit' | t }}</legend>
        <div class="split">
          @for (difficulty of difficulties; track difficulty) {
            <generic-input
              [label]="difficultyLabels[difficulty] | t"
              inputmode="numeric"
              [disabled]="disabled()"
              [value]="numberText(difficultyPercent(difficulty))"
              (valueChange)="setDifficultyPercent(difficulty, $event)"
            />
          }
        </div>
        <p id="difficulty-sum" class="sum" aria-live="polite">
          {{ 'theoretical.generator.form.sum' | t: { total: difficultySum() } }}
        </p>
        @if (errors().difficultyPercent) {
          <p id="difficulty-error" class="field-error">
            {{ errors().difficultyPercent }}
          </p>
        }
      </fieldset>

      <fieldset class="group">
        <legend>{{ 'theoretical.generator.form.optional' | t }}</legend>
        <generic-input
          [label]="'theoretical.generator.form.focus' | t"
          [hint]="'theoretical.generator.form.focusHint' | t: { max: focusTopicMax }"
          [maxlength]="focusTopicMax"
          [error]="errors().focusTopic ?? ''"
          [disabled]="disabled()"
          [value]="value().focusTopic"
          (valueChange)="patch({ focusTopic: $event })"
        />
        <generic-textarea
          [label]="'theoretical.generator.form.instructions' | t"
          [hint]="'theoretical.generator.form.instructionsHint' | t"
          [maxLength]="instructionsMax"
          [showCount]="true"
          [rows]="3"
          [error]="errors().instructions ?? ''"
          [disabled]="disabled()"
          [value]="value().instructions"
          (valueChange)="patch({ instructions: $event })"
        />
      </fieldset>

      @if (violations().length > 0) {
        <generic-callout
          tone="danger"
          [title]="'theoretical.generator.form.rejected' | t"
          [live]="true"
        >
          <ul>
            @for (violation of violations(); track violation) {
              <li>{{ violation }}</li>
            }
          </ul>
        </generic-callout>
      }

      <div class="actions">
        <generic-button type="submit" variant="primary" [disabled]="disabled()">
          {{
            (submitting()
              ? 'theoretical.generator.form.sending'
              : 'theoretical.generator.form.generate'
            ) | t
          }}
        </generic-button>
      </div>
    </form>
  `,
  styles: [
    `
      .generation-form {
        display: grid;
        gap: 1.25rem;
      }

      .group {
        display: grid;
        gap: 0.75rem;
        margin: 0;
        padding: 1rem;
        border: 1px solid var(--tpi-border);
        border-radius: 0.5rem;
      }

      legend {
        padding: 0 0.25rem;
        font-weight: 600;
        color: var(--tpi-text);
      }

      .hint,
      .sum {
        margin: 0;
        color: var(--tpi-text-secondary);
      }

      .documents {
        display: grid;
        gap: 0.75rem;
        margin: 0;
        padding: 0;
        list-style: none;
      }

      .pages,
      .split {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(min(10rem, 100%), 1fr));
        /* A long type name takes two lines: its field stays in line with the others. */
        align-items: end;
        gap: 0.75rem;
      }

      .pages {
        padding-inline-start: 1.75rem;
      }

      .field-error {
        margin: 0;
        color: var(--tpi-danger);
      }
      .visually-hidden {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }

      .actions {
        display: flex;
        justify-content: flex-end;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GenerationRequestFormComponent {
  private readonly i18n = inject(I18nPort);

  /** What the professor filled in; the page keeps it between visits to the status. */
  readonly value = model.required<GenerationFormValue>();
  /** Documents the generator can read for the selected cohort. */
  readonly material = input.required<GenerationMaterialDocument[]>();
  /** Message of each invalid field, from the page's validation. */
  readonly errors = input<GenerationFormErrors>({});
  /** One polite region for the whole form instead of an alert per field. */
  protected readonly errorSummary = computed(() =>
    [this.errors().documents, this.errors().typePercent, this.errors().difficultyPercent]
      .filter(message => !!message)
      .join(' '),
  );
  /** Field messages of a `400 validation_error` from llm-service. */
  readonly violations = input<string[]>([]);
  /** Whether the request is being sent. */
  readonly submitting = input(false);
  /** The professor asked to send the request. */
  readonly submitted = output<void>();

  protected readonly types = GENERATED_QUESTION_TYPES;
  protected readonly typeLabels = GENERATED_QUESTION_TYPE_LABELS;
  protected readonly difficulties = GENERATED_QUESTION_DIFFICULTIES;
  protected readonly difficultyLabels = GENERATED_QUESTION_DIFFICULTY_LABELS;
  protected readonly maxDocuments = MAX_DOCUMENTS;
  protected readonly minQuestions = MIN_QUESTIONS;
  protected readonly maxQuestions = MAX_QUESTIONS;
  protected readonly focusTopicMax = FOCUS_TOPIC_MAX_LENGTH;
  protected readonly instructionsMax = INSTRUCTIONS_MAX_LENGTH;

  protected readonly disabled = computed(() => this.submitting());

  protected readonly typeSum = computed(() => sumOf(this.value().typePercent));

  protected readonly difficultySum = computed(() => sumOf(this.value().difficultyPercent));

  protected numberText(value: number): string {
    return Number.isNaN(value) ? '' : String(value);
  }

  protected pagesLabel(pageCount: number): string {
    return this.i18n.t(
      pageCount === 1 ? 'theoretical.generator.form.onePage' : 'theoretical.generator.form.pages',
      { count: pageCount },
    );
  }

  protected pageText(page: number | null): string {
    return page === null ? '' : String(page);
  }

  protected typePercent(type: GeneratedQuestionType): number {
    return this.value().typePercent[TYPE_PERCENT_FIELD[type]];
  }

  protected difficultyPercent(difficulty: GeneratedQuestionDifficulty): number {
    return this.value().difficultyPercent[DIFFICULTY_PERCENT_FIELD[difficulty]];
  }

  protected chosen(documentId: string): GenerationFormDocument | undefined {
    return this.value().documents.find(document => document.documentId === documentId);
  }

  protected isChosen(documentId: string): boolean {
    return this.chosen(documentId) !== undefined;
  }

  protected patch(change: Partial<GenerationFormValue>): void {
    this.value.update(current => ({ ...current, ...change }));
  }

  protected toggleDocument(documentId: string, checked: boolean): void {
    const others = this.value().documents.filter(document => document.documentId !== documentId);
    this.patch({
      documents: checked ? [...others, { documentId, pageFrom: null, pageTo: null }] : others,
    });
  }

  protected setPage(documentId: string, edge: 'pageFrom' | 'pageTo', text: string): void {
    this.patch({
      documents: this.value().documents.map(document =>
        document.documentId === documentId
          ? { ...document, [edge]: parseNumberField(text) }
          : document,
      ),
    });
  }

  protected setTotal(text: string): void {
    this.patch({ totalQuestions: parseNumberField(text) ?? Number.NaN });
  }

  protected setTypePercent(type: GeneratedQuestionType, text: string): void {
    this.patch({
      typePercent: {
        ...this.value().typePercent,
        [TYPE_PERCENT_FIELD[type]]: parseNumberField(text) ?? Number.NaN,
      },
    });
  }

  protected setDifficultyPercent(difficulty: GeneratedQuestionDifficulty, text: string): void {
    this.patch({
      difficultyPercent: {
        ...this.value().difficultyPercent,
        [DIFFICULTY_PERCENT_FIELD[difficulty]]: parseNumberField(text) ?? Number.NaN,
      },
    });
  }
}
