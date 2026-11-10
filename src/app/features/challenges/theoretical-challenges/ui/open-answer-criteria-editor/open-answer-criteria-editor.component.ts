import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  model,
  output,
} from '@angular/core';

import {
  GenericButtonStyle,
  GenericIcon,
  GenericIconButton,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericStatusLabel,
  GenericTextarea,
  GenericTooltip,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';
import { HelpHintComponent } from '../../../../../core/ui/help-hint/help-hint.component';
import {
  criteriaTextLength,
  CriterionField,
  criterionKey,
  criterionProblem,
  formatWeight,
  FULL_WEIGHT_HUNDREDTHS,
  weightsSumHundredths,
} from '../../data-access/open-answer-criteria.rules';
import {
  formatWeight as formatChoiceWeight,
  round2,
  splitExactly,
  weightChoices,
} from '../../data-access/weight-choices';
import {
  MAX_CRITERIA,
  MAX_GRADING_INSTRUCTIONS_LENGTH,
} from '../../data-access/open-answer-rubric.models';
import { FieldErrors, OpenAnswerGradingCriterion } from '../../data-access/theory-bank.models';

/** Where the back reports the problems of the criteria (D24). */
const CRITERIA_FIELD = 'criterion.criteria';

/** The i18n branch of the codes the back sends for the criteria. */
const ERRORS_KEY = 'theoryBank.errors.item.criterion.open_answer';

/** A share as a select option: the stored number is the value, the number with its unit the label. */
const weightOption = (value: number): GenericSelectOption => ({
  value: String(value),
  label: `${formatChoiceWeight(value)} %`,
});

let nextEditorId = 0;

/**
 * The weighted criteria of the rubric of an open question (D24). Optional: "Add criteria" starts
 * with one row; each row has a name, a description and a weight, and the weights add up to 100.
 *
 * The professor never types the key: a row made here takes it from its name and follows it while
 * the question is not saved, so it never repeats; a row that came saved keeps its key on rename,
 * because the score per criterion (T-R3) is read by it. Lengths count code points, as the back.
 * The warnings only tell before sending: the 400 of the back is the source of truth, and its
 * problems of each row show on that row.
 *
 * The criteria are the professor's: nothing here reaches the student.
 */
@Component({
  selector: 'app-open-answer-criteria-editor',
  imports: [
    GenericButtonStyle,
    GenericIcon,
    GenericIconButton,
    GenericInput,
    GenericSelect,
    GenericStatusLabel,
    GenericTextarea,
    GenericTooltip,
    HelpHintComponent,
    TPipe,
  ],
  templateUrl: './open-answer-criteria-editor.component.html',
  styleUrl: './open-answer-criteria-editor.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OpenAnswerCriteriaEditorComponent {
  private readonly i18n = inject(I18nPort);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  /** The criteria of the rubric; empty when the question has none. Two-way with the form. */
  readonly criteria = model<OpenAnswerGradingCriterion[]>([]);

  /** The field problems of the back; this editor reads `criterion.criteria[i].<field>`. */
  readonly errors = input<FieldErrors>({});

  /** The general instruction, which counts towards the 4000 code points of the whole text. */
  readonly generalInstructions = input('');

  /** Whether each row offers saving it in the course library (T-R4). */
  readonly library = input(false);

  /** The row being saved in the library, if any: the save buttons wait for it. */
  readonly savingRow = input<number | null>(null);

  /** The professor asked to save one row in the course library (T-R4). */
  readonly saveRow = output<number>();

  protected readonly maxCriteria = MAX_CRITERIA;
  protected readonly maxText = MAX_GRADING_INSTRUCTIONS_LENGTH;
  protected readonly sumId = `criteria-sum-${nextEditorId++}`;
  protected readonly titleId = `${this.sumId}-title`;

  protected readonly full = computed(() => this.criteria().length >= MAX_CRITERIA);

  private readonly sumHundredths = computed(() => weightsSumHundredths(this.criteria()));

  /** The shares every weight select offers: one per row, above 0, the same for each row. */
  private readonly weightValues = computed(() =>
    weightChoices({ rows: this.criteria().length, allowNegative: false, current: null }).filter(
      value => value > 0,
    ),
  );
  private readonly weightBaseOptions = computed(() => this.weightValues().map(weightOption));

  /** Whether the weights add up to exactly 100, compared in hundredths. */
  protected readonly sumIsValid = computed(() => this.sumHundredths() === FULL_WEIGHT_HUNDREDTHS);

  /** The weights go past 100, so the sum says how much is over instead of how much is missing. */
  protected readonly sumIsOver = computed(() => this.sumHundredths() > FULL_WEIGHT_HUNDREDTHS);

  /** The sum on screen, with the separators of the active language. */
  protected readonly sumText = computed(() => this.format(this.sumHundredths()));

  /** How far the sum is from 100, in the same format. */
  protected readonly gapText = computed(() =>
    this.format(Math.abs(this.sumHundredths() - FULL_WEIGHT_HUNDREDTHS)),
  );

  protected readonly textLength = computed(() =>
    criteriaTextLength(this.criteria(), this.generalInstructions()),
  );

  /** The text total only matters near the limit: from 80% of it, and over it. */
  protected readonly showTotal = computed(() => this.textLength() >= this.maxText * 0.8);

  /**
   * Keys this editor made for rows the back has not saved yet: only those follow their name.
   * A value set from outside (a question loaded or saved) clears them, so its keys stay fixed.
   */
  private readonly draftKeys = new Set<string>();
  private lastWritten: OpenAnswerGradingCriterion[] | null = null;

  constructor() {
    effect(() => {
      if (this.criteria() !== this.lastWritten) {
        this.draftKeys.clear();
      }
    });
  }

  /**
   * The message of one field of one row: the back's first, then the front's warning.
   * @param index the row, from 0 as the back counts
   * @param field the field of the row
   * @returns the message to show, or an empty string
   */
  protected rowError(index: number, field: CriterionField): string {
    const row = `${CRITERIA_FIELD}[${index}]`;
    // The key has no box of its own: it comes from the name, so its problems show there.
    // The key and the library reference have no box of their own: they show under the name.
    const fromBack =
      this.errors()[`${row}.${field}`] ||
      (field === 'name'
        ? this.errors()[`${row}.key`] || this.errors()[`${row}.saved_criterion_ref`]
        : '');
    if (fromBack) {
      return fromBack;
    }
    const criterion = this.criteria()[index];
    const problem = criterion ? criterionProblem(criterion, field) : null;
    return problem ? this.i18n.t(`${ERRORS_KEY}.${problem}`) : '';
  }

  private format(hundredths: number): string {
    return formatWeight(hundredths / 100, this.i18n.locale());
  }

  /** The weight as the select shows it: empty when it is not a number. */
  protected weightText(weight: number): string {
    return Number.isFinite(weight) ? String(weight) : '';
  }

  /**
   * The choices of one row's weight select: the even shares of the rows and the row's own weight
   * when the list does not have it (a share from an earlier split, or a value from the library).
   * @param weight the weight the row holds
   * @returns the options of the select, without 0 (a criterion weighs more than 0)
   */
  weightOptions(weight: number): GenericSelectOption[] {
    if (!Number.isFinite(weight) || this.weightValues().includes(round2(weight))) {
      return this.weightBaseOptions();
    }
    return weightChoices({
      rows: this.criteria().length,
      allowNegative: false,
      current: weight,
    })
      .filter(value => value > 0)
      .map(weightOption);
  }

  /** Adds a row (the first one when the rubric had none), with the weight still missing. */
  add(): void {
    const rows = this.criteria();
    if (rows.length >= MAX_CRITERIA) {
      return;
    }
    const remaining = Math.max(0, FULL_WEIGHT_HUNDREDTHS - weightsSumHundredths(rows)) / 100;
    this.write([...rows, { key: '', name: '', description: '', weight: remaining }]);
    this.focusAfterRender('.criterion-row:last-child input');
  }

  /** Gives every row an even share of 100 in hundredths; the last rows take the leftover hundredths. */
  splitEvenly(): void {
    const rows = this.criteria();
    if (rows.length === 0) {
      return;
    }
    const shares = splitExactly(rows.length);
    this.write(rows.map((row, i) => ({ ...row, weight: shares[i] })));
  }

  /**
   * Adds a criterion that comes from elsewhere, such as the course library (T-R4). Its key is kept
   * (the caller already made it unique) and the focus goes to its name.
   * @param criterion the new row
   * @returns false when the rubric already has the most criteria
   */
  append(criterion: OpenAnswerGradingCriterion): boolean {
    const rows = this.criteria();
    if (rows.length >= MAX_CRITERIA) {
      return false;
    }
    this.write([...rows, { ...criterion }]);
    this.focusAfterRender('.criterion-row:last-child input');
    return true;
  }

  /**
   * Removes one row; the focus goes to the add button so it is not lost.
   * @param index the row to remove
   */
  remove(index: number): void {
    const removed = this.criteria()[index];
    if (removed) {
      this.draftKeys.delete(removed.key);
    }
    this.write(this.criteria().filter((_, i) => i !== index));
    this.focusAfterRender('.add-criterion');
  }

  /**
   * The professor typed a name. A row made here takes its key from it; a saved row keeps its key.
   * @param index the row
   * @param name the new name
   */
  rename(index: number, name: string): void {
    const rows = this.criteria();
    const row = rows[index];
    if (!row) {
      return;
    }
    let key = row.key;
    if (key === '' || this.draftKeys.has(key)) {
      this.draftKeys.delete(key);
      const others = rows.filter((_, i) => i !== index).map(each => each.key);
      key = name.trim() === '' ? '' : criterionKey(name, others);
      if (key !== '') {
        this.draftKeys.add(key);
      }
    }
    this.patch(index, { name, key });
  }

  describe(index: number, description: string): void {
    this.patch(index, { description });
  }

  /**
   * The professor typed a weight. It is kept as typed, decimals included; an empty or unreadable
   * box is not a number, which the warning and the back both reject.
   * @param index the row
   * @param text what the box holds
   */
  weigh(index: number, text: string): void {
    const value = text.trim() === '' ? Number.NaN : Number(text.replace(',', '.'));
    this.patch(index, { weight: value });
  }

  private patch(index: number, change: Partial<OpenAnswerGradingCriterion>): void {
    this.write(this.criteria().map((row, i) => (i === index ? { ...row, ...change } : row)));
  }

  private write(rows: OpenAnswerGradingCriterion[]): void {
    this.lastWritten = rows;
    this.criteria.set(rows);
  }

  private focusAfterRender(selector: string): void {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }
}
