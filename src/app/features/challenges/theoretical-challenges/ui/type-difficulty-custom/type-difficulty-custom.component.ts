import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';

import { GenericButton, GenericIcon } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../core/i18n';

import { CountFieldComponent } from '../count-field/count-field.component';
import { GeneratorSectionComponent } from '../generator-section/generator-section.component';

import {
  ChoiceConfig,
  DIFFICULTY_PERCENT_FIELD,
  GENERATED_QUESTION_DIFFICULTIES,
  GENERATED_QUESTION_DIFFICULTY_LABELS,
  GENERATED_QUESTION_TYPE_LABELS,
  GeneratedQuestionDifficulty,
  GeneratedQuestionType,
} from '../../data-access/question-generator.models';
import {
  DifficultyCount,
  MAX_CHOICE_OPTIONS,
  MIN_CHOICE_OPTIONS,
  TypeDifficultyPlan,
  assignedDifficultyOf,
  choicesOfType,
  difficultyOfPlan,
} from '../../data-access/question-generator.rules';

/** Whether the generator can write a question of this shape. */
const isValidChoice = ({ options, correct }: ChoiceConfig): boolean =>
  options >= MIN_CHOICE_OPTIONS &&
  options <= MAX_CHOICE_OPTIONS &&
  correct >= 1 &&
  correct < options;

/**
 * The custom split of one type: how many questions of each difficulty and, for a multiple choice,
 * the options and right answers of each question. It works on a copy: "Listo" hands it over and
 * "Volver al pedido" drops it. Presentational.
 */
@Component({
  selector: 'app-type-difficulty-custom',
  imports: [CountFieldComponent, GeneratorSectionComponent, GenericButton, GenericIcon, TPipe],
  template: `
    <div class="custom">
      <generic-button class="back" variant="ghost" size="sm" (click)="cancelled.emit()">
        <generic-icon name="arrow-left" [size]="16" />
        {{ 'theoretical.generator.custom.back' | t }}
      </generic-button>

      <header>
        <h3 class="title">
          {{ 'theoretical.generator.custom.title' | t: { type: typeLabels[type()] | t } }}
        </h3>
        <p class="hint">
          {{
            (isChoice()
              ? 'theoretical.generator.custom.hintChoice'
              : 'theoretical.generator.custom.hint'
            ) | t
          }}
        </p>
      </header>

      <app-generator-section
        [number]="1"
        [title]="'theoretical.generator.custom.byDifficulty' | t"
        [badge]="'theoretical.generator.custom.assigned' | t: { count: assigned(), total: count() }"
        [tone]="sumMatches() ? 'success' : 'neutral'"
      >
        <div class="levels">
          @for (difficulty of difficulties; track difficulty) {
            <app-count-field
              compact
              [label]="difficultyLabels[difficulty] | t"
              [value]="levelCount(difficulty)"
              [max]="count()"
              (valueChange)="setLevel(difficulty, $event)"
            />
          }
        </div>
        <p class="hint" [class.error]="tried() && !sumMatches()">
          {{
            'theoretical.generator.custom.sumHint'
              | t: { type: typeLabels[type()] | t, count: count() }
          }}
        </p>
      </app-generator-section>

      @if (isChoice()) {
        <app-generator-section
          [number]="2"
          [title]="'theoretical.generator.custom.eachQuestion' | t"
          [badge]="'theoretical.generator.custom.questions' | t: { count: count() }"
          [hint]="'theoretical.generator.custom.eachQuestionHint' | t"
        >
          <div class="columns" aria-hidden="true">
            <span>{{ 'theoretical.generator.custom.questionColumn' | t }}</span>
            <span>{{ 'theoretical.generator.custom.difficultyColumn' | t }}</span>
            <span>{{ 'theoretical.generator.custom.options' | t }}</span>
            <span>{{ 'theoretical.generator.custom.correct' | t }}</span>
          </div>
          <ol class="questions">
            @for (row of rows(); track row.index) {
              <li class="question">
                <span class="position">{{ row.index + 1 }}</span>
                <span class="level">{{ difficultyLabels[row.difficulty] | t }}</span>
                <app-count-field
                  labelHidden
                  [label]="'theoretical.generator.custom.options' | t"
                  [value]="row.choice.options"
                  [min]="minOptions"
                  [max]="maxOptions"
                  (valueChange)="setOptions(row.index, $event)"
                />
                <app-count-field
                  labelHidden
                  [label]="'theoretical.generator.custom.correct' | t"
                  [value]="row.choice.correct"
                  [min]="1"
                  [max]="maxCorrect(row.choice)"
                  (valueChange)="setCorrect(row.index, $event)"
                />
              </li>
            }
          </ol>
          @if (tried() && !choicesValid()) {
            <p class="hint error">
              {{
                'theoretical.generator.custom.choicesError'
                  | t: { min: minOptions, max: maxOptions }
              }}
            </p>
          }
        </app-generator-section>
      }

      <generic-button variant="primary" block (click)="apply()">
        {{ 'theoretical.generator.custom.done' | t }}
      </generic-button>
    </div>
  `,
  styles: [
    `
      .custom {
        display: grid;
        gap: var(--space-4);
      }

      .back {
        justify-self: start;
      }

      .title,
      .hint {
        margin: 0;
      }

      .hint {
        color: var(--tpi-text-secondary);
      }

      .hint.error {
        color: var(--tpi-danger);
      }

      .levels {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(14rem, 100%), 1fr));
        gap: var(--space-3);
      }

      .questions {
        display: grid;
        gap: var(--space-2);
        margin: 0;
        padding: 0;
        list-style: none;
      }

      /* The header and the rows share their columns. */
      .columns,
      .question {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        align-items: center;
        gap: var(--space-3);
        border-block-end: 1px solid var(--tpi-border);
      }

      .columns {
        padding-block-end: var(--space-2);
        font-weight: 600;
        color: var(--tpi-text-secondary);
      }

      .question {
        padding-block: var(--space-2);
      }

      .question:last-child {
        border-block-end: 0;
      }

      .position {
        font-weight: 600;
      }

      .level {
        color: var(--tpi-text-secondary);
      }

      @media (max-width: 40rem) {
        .columns {
          display: none;
        }

        .question {
          grid-template-columns: 2rem 1fr;
        }

        .question app-count-field {
          grid-column: 1 / -1;
        }
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TypeDifficultyCustomComponent {
  /** The type being customized. */
  readonly type = input.required<GeneratedQuestionType>();
  /** The questions the request asks for of this type. */
  readonly count = input.required<number>();
  /** What the type has now; a new custom split starts from what it asks for. */
  readonly plan = input<TypeDifficultyPlan | undefined>(undefined);
  /** The professor finished: the new plan of the type. */
  readonly applied = output<TypeDifficultyPlan>();
  /** The professor went back without keeping the changes. */
  readonly cancelled = output<void>();

  protected readonly difficulties = GENERATED_QUESTION_DIFFICULTIES;
  protected readonly difficultyLabels = GENERATED_QUESTION_DIFFICULTY_LABELS;
  protected readonly typeLabels = GENERATED_QUESTION_TYPE_LABELS;
  protected readonly minOptions = MIN_CHOICE_OPTIONS;
  protected readonly maxOptions = MAX_CHOICE_OPTIONS;

  protected readonly tried = signal(false);
  protected readonly isChoice = computed(() => this.type() === 'MULTIPLE_CHOICE');

  private readonly split = linkedSignal<DifficultyCount>(() =>
    difficultyOfPlan(this.plan(), this.count()),
  );
  private readonly choices = linkedSignal<ChoiceConfig[]>(() =>
    choicesOfType(this.plan()?.choices ?? [], this.count()),
  );

  protected readonly assigned = computed(() => assignedDifficultyOf(this.split()));
  protected readonly sumMatches = computed(() => this.assigned() === this.count());
  protected readonly choicesValid = computed(() => this.choices().every(isValidChoice));

  /** Each question in order of difficulty, the order the request sends the shapes in. */
  protected readonly rows = computed(() => {
    const levels = this.difficulties.flatMap(difficulty =>
      Array.from({ length: this.levelCount(difficulty) || 0 }, () => difficulty),
    );
    return this.choices().map((choice, index) => ({
      index,
      choice,
      // While the sum does not match, a question may not have its level yet.
      difficulty: levels[index] ?? levels.at(-1) ?? 'MEDIUM',
    }));
  });

  protected levelCount(difficulty: GeneratedQuestionDifficulty): number {
    return this.split()[DIFFICULTY_PERCENT_FIELD[difficulty]];
  }

  protected setLevel(difficulty: GeneratedQuestionDifficulty, count: number): void {
    this.split.update(split => ({ ...split, [DIFFICULTY_PERCENT_FIELD[difficulty]]: count }));
  }

  /** At least one option has to stay wrong. */
  protected maxCorrect({ options }: ChoiceConfig): number {
    return Math.max((options || MIN_CHOICE_OPTIONS) - 1, 1);
  }

  /** Fewer options take the right answers down with them, so the shape stays possible. */
  protected setOptions(index: number, options: number): void {
    this.setChoice(index, choice => ({
      options,
      correct:
        options >= MIN_CHOICE_OPTIONS ? Math.min(choice.correct, options - 1) : choice.correct,
    }));
  }

  protected setCorrect(index: number, correct: number): void {
    this.setChoice(index, choice => ({ ...choice, correct }));
  }

  protected apply(): void {
    this.tried.set(true);
    if (!this.sumMatches() || (this.isChoice() && !this.choicesValid())) {
      return;
    }
    this.applied.emit({
      mode: 'CUSTOM',
      custom: this.split(),
      choices: this.isChoice() ? this.choices() : [],
    });
  }

  private setChoice(index: number, change: (choice: ChoiceConfig) => ChoiceConfig): void {
    this.choices.update(choices =>
      choices.map((choice, other) => (other === index ? change(choice) : choice)),
    );
  }
}
