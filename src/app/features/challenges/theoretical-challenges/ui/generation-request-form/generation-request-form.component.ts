import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  model,
  output,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericDisclosure,
  GenericInput,
  GenericProgress,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';

import { CountFieldComponent } from '../count-field/count-field.component';
import { GenerationMaterialPickerComponent } from '../generation-material-picker/generation-material-picker.component';
import { QuestionTypeCountsComponent } from '../question-type-counts/question-type-counts.component';

import { chosenMaterial } from '../../data-access/generation-material.rules';
import {
  DIFFICULTY_PERCENT_FIELD,
  GENERATED_QUESTION_DIFFICULTIES,
  GENERATED_QUESTION_DIFFICULTY_LABELS,
  GENERATED_QUESTION_TYPES,
  GeneratedQuestionDifficulty,
  GenerationMaterialDocument,
} from '../../data-access/question-generator.models';
import {
  DifficultyCount,
  FOCUS_TOPIC_MAX_LENGTH,
  GenerationFormErrors,
  GenerationFormField,
  GenerationFormValue,
  INSTRUCTIONS_MAX_LENGTH,
  MAX_DOCUMENTS,
  MAX_QUESTIONS,
  MIN_QUESTIONS,
  TypeCount,
  assignedDifficultyOf,
  rescaleDifficulty,
  spreadEvenly,
  totalQuestionsOf,
} from '../../data-access/question-generator.rules';

/**
 * The groups of the form in screen order, the fields each one shows the errors of, and the
 * controls the focus may land on. The optional group picks its field by the error.
 */
const FIELD_GROUPS: readonly {
  name: 'documents' | 'questions' | 'difficulty' | 'optional';
  fields: readonly GenerationFormField[];
  controls: string;
}[] = [
  { name: 'documents', fields: ['documents'], controls: 'input[type="checkbox"]' },
  // With no type chosen there is no count field: "Agregar tipo" is the way on.
  { name: 'questions', fields: ['typeCount', 'totalQuestions'], controls: 'input, button' },
  { name: 'difficulty', fields: ['difficultyCount'], controls: 'input' },
  { name: 'optional', fields: ['focusTopic', 'instructions'], controls: 'input, textarea' },
];

/**
 * Form of a generation request (HU85, HU120): the material, the questions by type, how they
 * spread among the difficulties, and an optional focus topic and instructions.
 * Presentational: it edits the value and emits the submission; the page validates, sends
 * and shows the result.
 */
@Component({
  selector: 'app-generation-request-form',
  imports: [
    CountFieldComponent,
    GenerationMaterialPickerComponent,
    QuestionTypeCountsComponent,
    GenericButton,
    GenericCallout,
    GenericDisclosure,
    GenericInput,
    GenericProgress,
    GenericTextarea,
    TPipe,
  ],
  template: `
    <form class="generation-form" novalidate (submit)="$event.preventDefault(); submitted.emit()">
      <p class="visually-hidden" role="status">{{ errorSummary() }}</p>

      <generic-disclosure
        icon="pdf"
        [title]="'theoretical.generator.form.material' | t"
        [summary]="materialSummary()"
        [open]="materialOpen()"
        (openChange)="materialOpen.set($event)"
      >
        <fieldset
          class="group"
          data-group="documents"
          [attr.aria-describedby]="errors().documents ? 'documents-error' : null"
        >
          <legend class="visually-hidden">{{ 'theoretical.generator.form.material' | t }}</legend>
          <p class="hint">
            {{ 'theoretical.generator.form.materialHint' | t: { max: maxDocuments } }}
          </p>
          <app-generation-material-picker
            [material]="material()"
            [documents]="value().documents"
            [disabled]="disabled()"
            (documentsChange)="patch({ documents: $event })"
          />
          @if (errors().documents) {
            <p id="documents-error" class="field-error">{{ errors().documents }}</p>
          }
        </fieldset>
      </generic-disclosure>

      <generic-disclosure
        icon="quiz"
        [title]="'theoretical.generator.form.questionsByType' | t"
        [summary]="'theoretical.generator.form.total' | t: { count: total() }"
        [open]="questionsOpen()"
        (openChange)="questionsOpen.set($event)"
      >
        <fieldset
          class="group"
          data-group="questions"
          [attr.aria-describedby]="questionsDescribedBy()"
        >
          <legend class="visually-hidden">
            {{ 'theoretical.generator.form.questionsByType' | t }}
          </legend>
          <p id="type-hint" class="hint">
            {{ 'theoretical.generator.form.typeSplitHint' | t: { count: types.length } }}
          </p>
          <app-question-type-counts
            [counts]="value().typeCount"
            [disabled]="disabled()"
            (countsChange)="setTypeCount($event)"
          />
          <p id="type-sum" class="sum" aria-live="polite">
            {{ 'theoretical.generator.form.total' | t: { count: total() } }}
            ·
            {{
              'theoretical.generator.form.quantityHint'
                | t: { min: minQuestions, max: maxQuestions }
            }}
          </p>
          @if (errors().typeCount || errors().totalQuestions) {
            <p id="type-error" class="field-error">
              {{ errors().typeCount ?? errors().totalQuestions }}
            </p>
          }
        </fieldset>
      </generic-disclosure>

      <generic-disclosure
        icon="star"
        [title]="'theoretical.generator.form.difficultySplit' | t"
        [summary]="difficultySummary()"
        [open]="difficultyOpen()"
        (openChange)="difficultyOpen.set($event)"
      >
        <fieldset
          class="group"
          data-group="difficulty"
          [attr.aria-describedby]="
            'difficulty-sum' + (errors().difficultyCount ? ' difficulty-error' : '')
          "
        >
          <legend class="visually-hidden">
            {{ 'theoretical.generator.form.difficultySplit' | t }}
          </legend>
          <div class="levels">
            @for (difficulty of difficulties; track difficulty) {
              <app-count-field
                [label]="difficultyLabels[difficulty] | t"
                [value]="difficultyCount(difficulty)"
                [max]="roomForDifficulty(difficulty)"
                [disabled]="disabled()"
                (valueChange)="setDifficultyCount(difficulty, $event)"
              />
            }
          </div>
          <div class="actions-row">
            <generic-button
              variant="secondary"
              size="sm"
              [disabled]="disabled() || total() === 0"
              (click)="spreadDifficultyEvenly()"
            >
              {{ 'theoretical.generator.form.spreadEvenly' | t }}
            </generic-button>
          </div>
          <generic-progress
            [value]="assigned()"
            [max]="total() || 1"
            [label]="'theoretical.generator.form.assignedLabel' | t"
            [valueText]="
              'theoretical.generator.form.totalOf' | t: { count: assigned(), max: total() }
            "
            [showValue]="true"
          />
          <p id="difficulty-sum" class="sum" aria-live="polite">
            {{ 'theoretical.generator.form.assigned' | t: { count: assigned(), total: total() } }}
          </p>
          @if (errors().difficultyCount) {
            <p id="difficulty-error" class="field-error">
              {{ errors().difficultyCount }}
            </p>
          }
        </fieldset>
      </generic-disclosure>

      <generic-disclosure
        icon="edit"
        [title]="'theoretical.generator.form.optional' | t"
        [summary]="'theoretical.generator.form.optionalSummary' | t"
        [open]="optionalOpen()"
        (openChange)="optionalOpen.set($event)"
      >
        <fieldset class="group" data-group="optional">
          <legend class="visually-hidden">{{ 'theoretical.generator.form.optional' | t }}</legend>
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
      </generic-disclosure>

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
  styleUrl: './generation-request-form.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GenerationRequestFormComponent {
  private readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  /** What the professor filled in; the page keeps it between visits to the status. */
  readonly value = model.required<GenerationFormValue>();
  /** Documents the generator can read for the selected cohort. */
  readonly material = input.required<GenerationMaterialDocument[]>();
  /** Message of each invalid field, from the page's validation. */
  readonly errors = input<GenerationFormErrors>({});
  /** One polite region for the whole form instead of an alert per field. */
  protected readonly errorSummary = computed(() =>
    [
      this.errors().documents,
      this.errors().typeCount,
      this.errors().totalQuestions,
      this.errors().difficultyCount,
    ]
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
  protected readonly difficulties = GENERATED_QUESTION_DIFFICULTIES;
  protected readonly difficultyLabels = GENERATED_QUESTION_DIFFICULTY_LABELS;
  protected readonly maxDocuments = MAX_DOCUMENTS;
  protected readonly minQuestions = MIN_QUESTIONS;
  protected readonly maxQuestions = MAX_QUESTIONS;
  protected readonly focusTopicMax = FOCUS_TOPIC_MAX_LENGTH;
  protected readonly instructionsMax = INSTRUCTIONS_MAX_LENGTH;

  protected readonly disabled = computed(() => this.submitting());

  /**
   * The material starts folded, its summary saying what is chosen; it opens by itself when
   * its field fails, and then stays as the professor leaves it.
   */
  protected readonly materialOpen = linkedSignal<string | undefined, boolean>({
    source: () => this.errors().documents,
    computation: (message, previous) => !!message || (previous?.value ?? false),
  });
  /** The other groups start open, and open again when their field fails. */
  protected readonly questionsOpen = linkedSignal(() =>
    this.reopenOn(this.errors().typeCount ?? this.errors().totalQuestions),
  );
  protected readonly difficultyOpen = linkedSignal(() =>
    this.reopenOn(this.errors().difficultyCount),
  );
  protected readonly optionalOpen = linkedSignal(() =>
    this.reopenOn(this.errors().focusTopic ?? this.errors().instructions),
  );

  /** What is chosen, said in the folded material: how many and their names. */
  protected readonly materialSummary = computed(() => {
    this.i18n.lang();
    const chosen = chosenMaterial(this.material(), this.value().documents);
    if (chosen.length === 0) {
      return this.i18n.t('theoretical.generator.form.chosenEmpty');
    }
    const count = this.i18n.t('theoretical.generator.form.chosen', {
      count: chosen.length,
      max: MAX_DOCUMENTS,
    });
    return `${count} · ${chosen.map(item => item.document.name).join(', ')}`;
  });

  /** The questions asked for: the sum of the questions of each type. */
  protected readonly total = computed(() => totalQuestionsOf(this.value()));

  protected readonly questionsDescribedBy = computed(
    () =>
      'type-hint type-sum' +
      (this.errors().typeCount || this.errors().totalQuestions ? ' type-error' : ''),
  );

  /** How many questions the difficulties take; it has to match the total. */
  protected readonly assigned = computed(() => assignedDifficultyOf(this.value().difficultyCount));

  /** The folded difficulty says each level, "Fácil 3 · Media 5 · Difícil 2". */
  protected readonly difficultySummary = computed(() => {
    this.i18n.lang();
    return this.difficulties
      .map(
        difficulty =>
          `${this.i18n.t(this.difficultyLabels[difficulty])} ${this.difficultyCount(difficulty) || 0}`,
      )
      .join(' · ');
  });

  /** What the difficulties were last set to, by the professor or by a loaded request. */
  private lastRescaled: DifficultyCount | undefined;
  /**
   * The proportions a new total is spread with: the difficulties as the professor or a loaded
   * request left them, not as an earlier rescale rounded them, so they never drift.
   */
  private readonly difficultyBase = linkedSignal<DifficultyCount, DifficultyCount>({
    source: () => this.value().difficultyCount,
    computation: (current, previous) =>
      previous && current === this.lastRescaled ? previous.value : current,
  });

  /**
   * HU120: after a send that did not validate, takes the focus to the first group that failed,
   * in screen order, opening it if the professor had folded it: to its empty field, or else to
   * its first control. The page calls it with the errors it is about to pass in.
   * @param errors the errors of the failed send
   */
  focusFirstError(errors: GenerationFormErrors): void {
    const failed = FIELD_GROUPS.find(group => group.fields.some(field => errors[field]));
    if (!failed) {
      return;
    }
    this.groupOpen[failed.name].set(true);
    // The group may only render its fields once open, with the errors already shown.
    afterNextRender(
      () => {
        const group = this.host.nativeElement.querySelector(`[data-group="${failed.name}"]`);
        const selector =
          failed.name === 'optional' ? (errors.focusTopic ? 'input' : 'textarea') : failed.controls;
        const controls = [
          ...(group?.querySelectorAll<HTMLInputElement | HTMLButtonElement>(selector) ?? []),
        ].filter(control => !control.disabled);
        const empty = controls.find(
          control => control instanceof HTMLInputElement && control.value.trim() === '',
        );
        (empty ?? controls[0])?.focus();
      },
      { injector: this.injector },
    );
  }

  private readonly groupOpen = {
    documents: this.materialOpen,
    questions: this.questionsOpen,
    difficulty: this.difficultyOpen,
    optional: this.optionalOpen,
  };

  /**
   * Reads the message of a group only so the group opens again when it changes.
   * @param _message the field error that, when it changes, opens the group
   */
  private reopenOn(_message: string | undefined): boolean {
    return true;
  }

  /** The most a level can take: what it has plus the questions not spread yet. */
  protected roomForDifficulty(difficulty: GeneratedQuestionDifficulty): number {
    const own = this.difficultyCount(difficulty);
    return Math.max(0, (Number.isNaN(own) ? 0 : own) + this.total() - this.assigned());
  }

  protected difficultyCount(difficulty: GeneratedQuestionDifficulty): number {
    return this.value().difficultyCount[DIFFICULTY_PERCENT_FIELD[difficulty]];
  }

  protected patch(change: Partial<GenerationFormValue>): void {
    this.value.update(current => ({ ...current, ...change }));
  }

  /** New questions by type spread their total among the difficulties, keeping the proportions. */
  protected setTypeCount(typeCount: TypeCount): void {
    const difficultyCount = rescaleDifficulty(
      this.difficultyBase(),
      totalQuestionsOf({ typeCount }),
    );
    this.lastRescaled = difficultyCount;
    this.patch({ typeCount, difficultyCount });
  }

  /** Splits the total in equal parts among the three levels. */
  protected spreadDifficultyEvenly(): void {
    this.patch({
      difficultyCount: spreadEvenly(['easy', 'medium', 'hard'] as const, this.total()),
    });
  }

  protected setDifficultyCount(difficulty: GeneratedQuestionDifficulty, count: number): void {
    this.patch({
      difficultyCount: {
        ...this.value().difficultyCount,
        [DIFFICULTY_PERCENT_FIELD[difficulty]]: count,
      },
    });
  }
}
