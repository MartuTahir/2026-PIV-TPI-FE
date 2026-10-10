import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import {
  GenericBadge,
  GenericButton,
  GenericCheckbox,
  GenericInput,
  GenericSelect,
  GenericSelectOption,
  GenericTextarea,
} from '@2026-p4-fe/ui';

import {
  FieldErrors,
  MatchingPair,
  MissingWordCriterion,
  MissingWordPayload,
  MultipleChoiceScoringMode,
  OpenAnswerCriterion,
  OpenAnswerPayload,
  PENALTY_FLOOR,
  QuestionScoring,
  TheoryItem,
  TheoryItemRequest,
  TheoryItemType,
} from '../../data-access/theory-bank.models';

/** Question types this form knows how to author. */
export const EDITABLE_THEORY_ITEM_TYPES: readonly TheoryItemType[] = [
  'MULTIPLE_CHOICE',
  'TRUE_FALSE',
  'MATCHING',
  'ORDERING',
  'SHORT_ANSWER',
  'NUMERIC',
  'MISSING_WORD',
  'OPEN_ANSWER',
];

/**
 * Tells whether the form can author a question type.
 * @param type the question type
 * @returns true when the form has an editor for it
 */
export const isEditableTheoryItemType = (type: TheoryItemType): boolean =>
  EDITABLE_THEORY_ITEM_TYPES.includes(type);

/**
 * Lists positions the way a sentence does: "2", "2 y 4", "1, 3 y 5".
 * @param positions one-based positions
 * @returns the positions joined for a message
 */
export const joinPositions = (positions: number[]): string =>
  positions.length === 1
    ? `${positions[0]}`
    : `${positions.slice(0, -1).join(', ')} y ${positions[positions.length - 1]}`;

/**
 * Names the blank entries of a list, e.g. "La opción 3 está vacía." or
 * "Las opciones 1 y 3 están vacías.".
 * @param values   the entries as typed
 * @param singular how one entry is named, e.g. "La opción"
 * @param plural   how several are named, e.g. "Las opciones"
 * @returns one message, or none when nothing is blank
 */
const blankMessages = (values: string[], singular: string, plural: string): string[] => {
  const blank = values.flatMap((value, i) => (value.trim() === '' ? [i + 1] : []));
  if (blank.length === 0) {
    return [];
  }
  const feminine = singular.startsWith('La');
  return blank.length === 1
    ? [`${singular} ${blank[0]} está ${feminine ? 'vacía' : 'vacío'}.`]
    : [`${plural} ${joinPositions(blank)} están ${feminine ? 'vacías' : 'vacíos'}.`];
};

/**
 * Whether a weight is one the service accepts: a whole number from -100 to 100.
 * @param weight the weight typed, in percent
 * @returns true when it can be sent
 */
const isValidWeight = (weight: number): boolean =>
  Number.isInteger(weight) && weight >= -100 && weight <= 100;

/**
 * Splits 100 evenly among some positions of a list, the first ones taking
 * what is left over: three get 34, 33 and 33.
 * @param weights   the current weights, one per option
 * @param positions the zero-based positions that share the 100
 * @returns the weights with those positions replaced
 */
const splitHundred = (weights: number[], positions: number[]): number[] => {
  const next = [...weights];
  const base = Math.floor(100 / positions.length);
  const remainder = 100 - base * positions.length;
  positions.forEach((index, position) => {
    next[index] = base + (position < remainder ? 1 : 0);
  });
  return next;
};

/** How each multiple-choice mode is named and explained to the professor. */
const MODE_TEXTS: Readonly<Record<MultipleChoiceScoringMode, { label: string; help: string }>> = {
  SINGLE: {
    label: 'Una correcta',
    help: 'El alumno elige una sola opción. Si es la correcta, suma lo que vale la pregunta.',
  },
  WEIGHTED: {
    label: 'Pesos por opción',
    help:
      'El alumno marca varias. Se suman los pesos de lo que marca: las correctas suman 100 % y ' +
      'las incorrectas pueden restar lo que quieras.',
  },
  ALL_OR_NOTHING: {
    label: 'Todo o nada',
    help: 'Suma lo que vale solo si marca exactamente las correctas. Si le falta alguna, 0.',
  },
  PARTIAL_WRONG_CANCELS: {
    label: 'Parcial, una incorrecta anula',
    help: 'Cada correcta marcada suma su parte. Si marca una incorrecta, se anula la pregunta.',
  },
};

/** What the penalty checkbox says for each multiple-choice mode. */
const MODE_PENALTY_LABELS: Readonly<Record<MultipleChoiceScoringMode, string>> = {
  SINGLE: 'Si elige una incorrecta, resta lo que vale la pregunta',
  WEIGHTED: 'Permitir que la pregunta reste hasta lo que vale (piso −100 %)',
  ALL_OR_NOTHING: 'Si marca una incorrecta, resta lo que vale la pregunta',
  PARTIAL_WRONG_CANCELS: 'Si marca una incorrecta, resta lo que vale la pregunta',
};

/** Values the form starts from: blank for a new question, the item's own for an edit. */
interface FormSeed {
  statement: string;
  penalty: boolean;
  mcOptions: string[];
  mcMode: MultipleChoiceScoringMode;
  mcCorrectIndex: number;
  mcCorrectSet: number[];
  mcWeights: number[];
  tfCorrectValue: boolean;
  matchingLeft: string[];
  matchingRight: string[];
  matchingPairs: MatchingPair[];
  orderingItems: string[];
  saAnswers: string[];
  numExpectedValue: string;
  numTolerance: string;
  openInstructions: string;
  openRubric: string;
  mwText: string;
  mwGaps: MissingWordGapDraft[];
}

export interface MissingWordGapDraft {
  options: string[];
  correctIndex: number;
}

const BLANK_SEED: FormSeed = {
  statement: '',
  penalty: false,
  mcOptions: ['', ''],
  mcMode: 'SINGLE',
  mcCorrectIndex: 0,
  mcCorrectSet: [0],
  mcWeights: [100, 0],
  tfCorrectValue: true,
  matchingLeft: ['', ''],
  matchingRight: ['', ''],
  matchingPairs: [],
  orderingItems: ['', ''],
  saAnswers: [''],
  numExpectedValue: '',
  numTolerance: '0',
  openInstructions: '',
  openRubric: '',
  mwText: '',
  mwGaps: [{ options: ['', ''], correctIndex: 0 }],
};

/**
 * Builds the starting values of the form from an existing question. A key
 * saved before the scoring modes existed still opens: with weights it is
 * "Pesos por opción", without them "Una correcta".
 * @param item the question being edited, or null for a new one
 * @returns the values every field starts from
 */
const seedFrom = (item: TheoryItem | null): FormSeed => {
  if (!item) {
    return BLANK_SEED;
  }
  const seed: FormSeed = { ...BLANK_SEED, statement: item.statement };
  const scoring = (item.criterion as { scoring?: QuestionScoring } | null)?.scoring;
  seed.penalty = scoring?.floor === PENALTY_FLOOR;
  switch (item.type) {
    case 'MULTIPLE_CHOICE': {
      const payload = item.payload as { options?: string[] };
      const criterion = item.criterion as {
        correctIndex?: number;
        correctIndexes?: number[];
        weights?: number[];
      };
      if (payload?.options?.length) {
        seed.mcOptions = [...payload.options];
      }
      const optionCount = seed.mcOptions.length;
      const hasWeights = Array.isArray(criterion?.weights) && criterion.weights.length > 0;
      seed.mcMode = scoring?.mode ?? (hasWeights ? 'WEIGHTED' : 'SINGLE');
      seed.mcCorrectIndex = criterion?.correctIndex ?? 0;
      seed.mcWeights = hasWeights
        ? [...(criterion.weights ?? [])]
        : Array.from({ length: optionCount }, (_, i): number =>
            i === seed.mcCorrectIndex ? 100 : 0,
          );
      const positives = seed.mcWeights.flatMap((w, i) => (w > 0 ? [i] : []));
      seed.mcCorrectSet = criterion?.correctIndexes?.length
        ? [...criterion.correctIndexes]
        : positives.length > 0
          ? positives
          : [seed.mcCorrectIndex];
      break;
    }
    case 'TRUE_FALSE': {
      const criterion = item.criterion as { correctValue?: boolean };
      seed.tfCorrectValue = criterion?.correctValue ?? true;
      break;
    }
    case 'MATCHING': {
      const payload = item.payload as { left?: string[]; right?: string[] };
      const criterion = item.criterion as { pairs?: MatchingPair[] };
      if (payload?.left?.length) {
        seed.matchingLeft = [...payload.left];
      }
      if (payload?.right?.length) {
        seed.matchingRight = [...payload.right];
      }
      if (criterion?.pairs?.length) {
        seed.matchingPairs = [...criterion.pairs];
      }
      break;
    }
    case 'ORDERING': {
      const criterion = item.criterion as { order?: string[] };
      const payload = item.payload as { items?: string[] };
      const list = criterion?.order ?? payload?.items ?? [];
      if (list.length) {
        seed.orderingItems = [...list];
      }
      break;
    }
    case 'SHORT_ANSWER': {
      const criterion = item.criterion as { answers?: string[] } | null;
      if (criterion?.answers?.length) {
        seed.saAnswers = [...criterion.answers];
      }
      break;
    }
    case 'NUMERIC': {
      const criterion = item.criterion as { expected_value?: number; tolerance?: number } | null;
      if (criterion?.expected_value !== undefined && criterion.expected_value !== null) {
        seed.numExpectedValue = String(criterion.expected_value);
      }
      if (criterion?.tolerance !== undefined && criterion.tolerance !== null) {
        seed.numTolerance = String(criterion.tolerance);
      }
      break;
    }
    case 'MISSING_WORD': {
      const payload = item.payload as MissingWordPayload | null;
      const criterion = item.criterion as MissingWordCriterion | null;
      seed.mwText = payload?.text ?? '';
      if (payload?.gaps?.length) {
        seed.mwGaps = payload.gaps.map((gap, i) => ({
          options: [...gap.options],
          correctIndex: criterion?.gaps?.[i]?.correct_index ?? 0,
        }));
      }
      break;
    }
    case 'OPEN_ANSWER': {
      const payload = item.payload as Partial<OpenAnswerPayload> | null;
      const criterion = item.criterion as OpenAnswerCriterion | null;
      seed.openInstructions = payload?.instructions ?? '';
      seed.openRubric = criterion?.rubric ?? '';
      break;
    }
  }
  return seed;
};

/**
 * The statement and the type-specific fields of a theory question, shared by
 * the bank editor (HU59) and the inline creation of "Armar cuestionario"
 * (HU60). It holds no service: the page owning it reads the request with
 * {@link buildRequest} and sends it.
 *
 * Besides its key, a multiple-choice or true/false question carries how it
 * is graded: a multiple choice picks one of four modes, and both can take
 * away what the question is worth when answered wrong (a -100 % floor).
 */
@Component({
  selector: 'app-theory-item-form',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCheckbox,
    GenericInput,
    GenericSelect,
    GenericTextarea,
  ],
  templateUrl: './theory-item-form.component.html',
  styleUrl: './theory-item-form.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TheoryItemFormComponent {
  /** Type of the question being authored. */
  readonly type = input.required<TheoryItemType>();

  /** Question being edited; the form starts blank when there is none. */
  readonly item = input<TheoryItem | null>(null);

  /** Backend validation messages keyed by field path (HU59 #3022). */
  readonly fieldErrors = input<FieldErrors>({});

  /** Tells this form apart when a page renders several, e.g. one per new question. */
  readonly key = input<string>('');

  private readonly seed = computed(() => seedFrom(this.item()));

  readonly statement = linkedSignal(() => this.seed().statement);

  /** Whether a wrong answer takes away what the question is worth (-100 % floor). */
  readonly penalty = linkedSignal(() => this.seed().penalty);

  // 1. MULTIPLE_CHOICE (HU59 #3021, HU70 #3472, #3473)
  readonly mcOptions = linkedSignal(() => this.seed().mcOptions);
  readonly mcMode = linkedSignal(() => this.seed().mcMode);
  /** The correct option of "Una correcta". */
  readonly mcCorrectIndex = linkedSignal(() => this.seed().mcCorrectIndex);
  /** The correct options of "Todo o nada" and "Parcial, una incorrecta anula". */
  readonly mcCorrectSet = linkedSignal(() => this.seed().mcCorrectSet);
  /** The weight of each option in "Pesos por opción", in percent. */
  readonly mcWeights = linkedSignal(() => this.seed().mcWeights);

  /** Options of the scoring mode select. */
  readonly mcModeOptions: GenericSelectOption[] = (
    Object.keys(MODE_TEXTS) as MultipleChoiceScoringMode[]
  ).map(mode => ({ value: mode, label: MODE_TEXTS[mode].label }));

  /** Explanation of the chosen mode. */
  readonly mcModeHelp = computed(() => MODE_TEXTS[this.mcMode()].help);

  /** Label of the penalty checkbox for the chosen mode. */
  readonly mcPenaltyLabel = computed(() => MODE_PENALTY_LABELS[this.mcMode()]);

  /** Whether the options carry their own weights. */
  readonly mcUsesWeights = computed(() => this.mcMode() === 'WEIGHTED');

  /** Whether the student marks several options instead of choosing one. */
  readonly mcMultipleAnswers = computed(() => this.mcMode() !== 'SINGLE');

  /** Sum of the weights of the correct options, which has to be 100. */
  readonly mcPositiveWeightsSum = computed(() =>
    this.mcWeights()
      .filter(w => w > 0)
      .reduce((acc, w) => acc + w, 0),
  );

  /** Sum of the weights of the wrong options: what marking all of them takes away. */
  readonly mcNegativeWeightsSum = computed(() =>
    this.mcWeights()
      .filter(w => w < 0)
      .reduce((acc, w) => acc + w, 0),
  );

  /** Whether a weight is not what the service stores: a whole number from -100 to 100. */
  readonly mcHasInvalidWeightRange = computed(() => this.mcWeights().some(w => !isValidWeight(w)));

  readonly mcWeightsValid = computed(
    () => !this.mcHasInvalidWeightRange() && this.mcPositiveWeightsSum() === 100,
  );

  // 2. TRUE_FALSE
  readonly tfCorrectValue = linkedSignal(() => this.seed().tfCorrectValue);

  // 3. MATCHING
  readonly matchingLeft = linkedSignal(() => this.seed().matchingLeft);
  readonly matchingRight = linkedSignal(() => this.seed().matchingRight);
  readonly matchingPairs = linkedSignal(() => this.seed().matchingPairs);

  // 4. ORDERING
  readonly orderingItems = linkedSignal(() => this.seed().orderingItems);

  // 5. OPEN_ANSWER (HU13): graded by a professor, so there is no key to compare against
  /** What the student has to do, shown under the statement. Required. */
  readonly openInstructions = linkedSignal(() => this.seed().openInstructions);
  /** The professor's grading guide. Optional, and the student never sees it. */
  readonly openRubric = linkedSignal(() => this.seed().openRubric);

  // 6. SHORT_ANSWER
  readonly saAnswers = linkedSignal(() => this.seed().saAnswers);

  // 7. NUMERIC
  readonly numExpectedValue = linkedSignal(() => this.seed().numExpectedValue);
  readonly numTolerance = linkedSignal(() => this.seed().numTolerance);

  // 8. MISSING_WORD
  readonly mwText = linkedSignal(() => this.seed().mwText);
  readonly mwGaps = linkedSignal(() => this.seed().mwGaps);

  /**
   * What is still missing or wrong for the question to be sent, one message
   * per problem and naming the field (e.g. "La opción 3 está vacía."). It
   * only covers what the form can tell; repeated values and other rules are
   * left to the backend, which answers next to each field.
   */
  readonly problems = computed((): string[] => {
    const found: string[] = [];
    if (this.statement().trim() === '') {
      found.push('Falta el enunciado.');
    }
    switch (this.type()) {
      case 'MULTIPLE_CHOICE':
        if (this.mcOptions().length < 2) {
          found.push('Necesita al menos 2 opciones.');
        }
        found.push(...blankMessages(this.mcOptions(), 'La opción', 'Las opciones'));
        found.push(...this.scoringProblems());
        break;
      case 'MATCHING': {
        found.push(...blankMessages(this.matchingLeft(), 'El concepto', 'Los conceptos'));
        found.push(...blankMessages(this.matchingRight(), 'La definición', 'Las definiciones'));
        const paired = new Set(this.matchingPairs().map(pair => pair.left));
        const unpaired = this.matchingLeft().filter(
          left => left.trim() !== '' && !paired.has(left),
        );
        if (unpaired.length > 0) {
          found.push(`Falta elegir la pareja de ${unpaired.map(left => `«${left}»`).join(', ')}.`);
        }
        break;
      }
      case 'ORDERING':
        if (this.orderingItems().length < 2) {
          found.push('Necesita al menos 2 elementos.');
        }
        found.push(...blankMessages(this.orderingItems(), 'El elemento', 'Los elementos'));
        break;
      case 'SHORT_ANSWER':
        if (this.saAnswers().length === 0 || this.saAnswers().every(a => a.trim() === '')) {
          found.push('Ingrese al menos una respuesta válida.');
        } else {
          found.push(...blankMessages(this.saAnswers(), 'La respuesta', 'Las respuestas'));
        }
        break;
      case 'NUMERIC': {
        const rawExpected = this.numExpectedValue().trim();
        const rawTolerance = this.numTolerance().trim();
        if (rawExpected === '' || isNaN(Number(rawExpected))) {
          found.push('Ingrese un valor numérico esperado válido.');
        }
        if (rawTolerance === '' || isNaN(Number(rawTolerance))) {
          found.push('Ingrese una tolerancia válida.');
        } else if (Number(rawTolerance) < 0) {
          found.push('La tolerancia no puede ser negativa.');
        }
        break;
      }
      case 'MISSING_WORD': {
        const text = this.mwText().trim();
        if (text === '') {
          found.push('Falta el texto con huecos.');
        }
        const markers = (text.match(/___/g) ?? []).length;
        if (markers === 0) {
          found.push('El texto debe contener al menos un marcador «___».');
        }
        if (this.mwGaps().length === 0) {
          found.push('Debe configurar al menos un hueco.');
        } else if (markers !== this.mwGaps().length) {
          found.push(
            `La cantidad de marcadores «___» (${markers}) no coincide con los huecos configurados (${this.mwGaps().length}).`,
          );
        }
        this.mwGaps().forEach((gap, gapIdx) => {
          if (gap.options.length < 2) {
            found.push(`El hueco ${gapIdx + 1} necesita al menos 2 opciones.`);
          }
          const blanks = gap.options.flatMap((opt, optIdx) =>
            opt.trim() === '' ? [optIdx + 1] : [],
          );
          if (blanks.length > 0) {
            found.push(`En el hueco ${gapIdx + 1}, faltan completar opciones.`);
          }
        });
        break;
      }
      case 'OPEN_ANSWER':
        if (this.openInstructions().trim() === '') {
          found.push('Falta la consigna.');
        }
        break;
    }
    return found;
  });

  /** Whether the question can be sent: nothing in {@link problems}. */
  readonly isComplete = computed(() => this.problems().length === 0);

  // --- Handlers for MULTIPLE_CHOICE ---
  addMcOption(): void {
    this.mcOptions.update(opts => [...opts, '']);
    this.mcWeights.update(weights => [...weights, 0]);
  }

  removeMcOption(index: number): void {
    this.mcOptions.update(opts => opts.filter((_, i) => i !== index));
    this.mcWeights.update(weights => weights.filter((_, i) => i !== index));
    this.mcCorrectSet.update(set => set.filter(i => i !== index).map(i => (i > index ? i - 1 : i)));
    if (this.mcCorrectIndex() >= this.mcOptions().length) {
      this.mcCorrectIndex.set(Math.max(0, this.mcOptions().length - 1));
    }
  }

  updateMcOption(index: number, value: string): void {
    this.mcOptions.update(opts => {
      const copy = [...opts];
      copy[index] = value;
      return copy;
    });
  }

  updateMcWeight(index: number, weight: number): void {
    this.mcWeights.update(weights => {
      const copy = [...weights];
      copy[index] = isNaN(weight) ? 0 : weight;
      return copy;
    });
  }

  getMcWeight(index: number): string {
    return (this.mcWeights()[index] ?? 0).toString();
  }

  /**
   * Changes how the question is graded, carrying the correct options over:
   * what was correct in one mode stays correct in the next.
   * @param mode the new scoring mode
   */
  setMcMode(mode: MultipleChoiceScoringMode): void {
    const previous = this.mcMode();
    const correct = this.correctOptions();
    const kept = correct.length > 0 ? correct : [0];
    this.mcMode.set(mode);
    this.mcCorrectIndex.set(kept[0]);
    this.mcCorrectSet.set(kept);
    if (mode === 'WEIGHTED' && previous !== 'WEIGHTED') {
      // The 100 % goes to the options that are correct now; penalties typed before stay.
      this.mcWeights.set(
        splitHundred(
          this.mcWeights().map(w => Math.min(w, 0)),
          kept,
        ),
      );
    }
  }

  /** Whether an option counts as correct in the chosen mode. */
  isMcOptionCorrect(index: number): boolean {
    switch (this.mcMode()) {
      case 'SINGLE':
        return this.mcCorrectIndex() === index;
      case 'WEIGHTED':
        return (this.mcWeights()[index] ?? 0) > 0;
      default:
        return this.mcCorrectSet().includes(index);
    }
  }

  /**
   * Marks or unmarks an option as correct. With a single correct option it
   * becomes the one; with weights, the 100 % is split again among the correct
   * ones, keeping what the wrong ones take away.
   * @param index the option
   */
  toggleMcCorrectOption(index: number): void {
    switch (this.mcMode()) {
      case 'SINGLE':
        this.mcCorrectIndex.set(index);
        return;
      case 'WEIGHTED': {
        const weights = [...this.mcWeights()];
        const correct = weights.flatMap((w, i) => (w > 0 ? [i] : []));
        const isCorrect = correct.includes(index);
        if (isCorrect && correct.length === 1) {
          return;
        }
        const next = isCorrect
          ? correct.filter(i => i !== index)
          : [...correct, index].sort((a, b) => a - b);
        if (isCorrect) {
          weights[index] = 0;
        }
        this.mcWeights.set(splitHundred(weights, next));
        return;
      }
      default:
        this.mcCorrectSet.update(set =>
          set.includes(index)
            ? set.filter(i => i !== index)
            : [...set, index].sort((a, b) => a - b),
        );
    }
  }

  /**
   * Splits the 100 % evenly among the correct options. The wrong ones keep
   * their weight, so what they take away does not change.
   */
  splitMcWeightsEvenly(): void {
    const weights = this.mcWeights();
    const correct = weights.flatMap((w, i) => (w > 0 ? [i] : []));
    this.mcWeights.set(
      splitHundred(
        weights,
        correct.length > 0 ? correct : [Math.min(this.mcCorrectIndex(), weights.length - 1)],
      ),
    );
  }

  // --- Handlers for MATCHING ---
  addMatchingLeft(): void {
    this.matchingLeft.update(items => [...items, '']);
  }

  removeMatchingLeft(index: number): void {
    const itemToRemove = this.matchingLeft()[index];
    this.matchingLeft.update(items => items.filter((_, i) => i !== index));
    this.matchingPairs.update(pairs => pairs.filter(p => p.left !== itemToRemove));
  }

  updateMatchingLeft(index: number, value: string): void {
    const oldVal = this.matchingLeft()[index];
    this.matchingLeft.update(items => {
      const copy = [...items];
      copy[index] = value;
      return copy;
    });
    this.matchingPairs.update(pairs =>
      pairs.map(p => (p.left === oldVal ? { ...p, left: value } : p)),
    );
  }

  addMatchingRight(): void {
    this.matchingRight.update(items => [...items, '']);
  }

  removeMatchingRight(index: number): void {
    const itemToRemove = this.matchingRight()[index];
    this.matchingRight.update(items => items.filter((_, i) => i !== index));
    this.matchingPairs.update(pairs => pairs.filter(p => p.right !== itemToRemove));
  }

  updateMatchingRight(index: number, value: string): void {
    const oldVal = this.matchingRight()[index];
    this.matchingRight.update(items => {
      const copy = [...items];
      copy[index] = value;
      return copy;
    });
    this.matchingPairs.update(pairs =>
      pairs.map(p => (p.right === oldVal ? { ...p, right: value } : p)),
    );
  }

  setMatchingPair(leftItem: string, rightItem: string): void {
    this.matchingPairs.update(pairs => {
      const filtered = pairs.filter(p => p.left !== leftItem);
      if (rightItem) {
        filtered.push({ left: leftItem, right: rightItem });
      }
      return filtered;
    });
  }

  getMatchedRightFor(leftItem: string): string {
    const found = this.matchingPairs().find(p => p.left === leftItem);
    return found ? found.right : '';
  }

  // --- Handlers for ORDERING ---
  addOrderingItem(): void {
    this.orderingItems.update(items => [...items, '']);
  }

  removeOrderingItem(index: number): void {
    this.orderingItems.update(items => items.filter((_, i) => i !== index));
  }

  updateOrderingItem(index: number, value: string): void {
    this.orderingItems.update(items => {
      const copy = [...items];
      copy[index] = value;
      return copy;
    });
  }

  moveOrderingItemUp(index: number): void {
    if (index === 0) return;
    this.orderingItems.update(items => {
      const copy = [...items];
      const temp = copy[index - 1];
      copy[index - 1] = copy[index];
      copy[index] = temp;
      return copy;
    });
  }

  moveOrderingItemDown(index: number): void {
    if (index >= this.orderingItems().length - 1) return;
    this.orderingItems.update(items => {
      const copy = [...items];
      const temp = copy[index + 1];
      copy[index + 1] = copy[index];
      copy[index] = temp;
      return copy;
    });
  }

  // --- Handlers for SHORT_ANSWER ---
  addSaAnswer(): void {
    this.saAnswers.update(answers => [...answers, '']);
  }

  removeSaAnswer(index: number): void {
    this.saAnswers.update(answers => answers.filter((_, i) => i !== index));
  }

  updateSaAnswer(index: number, value: string): void {
    this.saAnswers.update(answers => answers.map((a, i) => (i === index ? value : a)));
  }

  // --- Handlers for MISSING_WORD ---
  insertMwMarker(): void {
    const current = this.mwText();
    const endsWithSpace = current.endsWith(' ') || current === '';
    this.mwText.set(current + (endsWithSpace ? '___ ' : ' ___ '));
    const markerCount = (this.mwText().match(/___/g) ?? []).length;
    if (markerCount > this.mwGaps().length) {
      this.addMwGap();
    }
  }

  addMwGap(): void {
    this.mwGaps.update(gaps => [...gaps, { options: ['', ''], correctIndex: 0 }]);
  }

  removeMwGap(gapIdx: number): void {
    this.mwGaps.update(gaps => gaps.filter((_, i) => i !== gapIdx));
  }

  addMwGapOption(gapIdx: number): void {
    this.mwGaps.update(gaps =>
      gaps.map((g, i) => (i === gapIdx ? { ...g, options: [...g.options, ''] } : g)),
    );
  }

  removeMwGapOption(gapIdx: number, optIdx: number): void {
    this.mwGaps.update(gaps =>
      gaps.map((g, i) => {
        if (i !== gapIdx) return g;
        const newOptions = g.options.filter((_, oi) => oi !== optIdx);
        const newCorrect =
          g.correctIndex >= newOptions.length ? Math.max(0, newOptions.length - 1) : g.correctIndex;
        return { options: newOptions, correctIndex: newCorrect };
      }),
    );
  }

  updateMwGapOption(gapIdx: number, optIdx: number, value: string): void {
    this.mwGaps.update(gaps =>
      gaps.map((g, i) =>
        i === gapIdx
          ? { ...g, options: g.options.map((opt, oi) => (oi === optIdx ? value : opt)) }
          : g,
      ),
    );
  }

  setMwGapCorrectIndex(gapIdx: number, optIdx: number): void {
    this.mwGaps.update(gaps =>
      gaps.map((g, i) => (i === gapIdx ? { ...g, correctIndex: optIdx } : g)),
    );
  }

  // --- Error helper for #3022 ---
  getFieldError(fieldKey: string): string {
    return this.fieldErrors()[fieldKey] ?? '';
  }

  /**
   * Checks what the backend cannot tell before sending: how a multiple-choice
   * question is graded (HU69, HU70).
   * @returns the message to show, or null when the question can be sent
   */
  validationError(): string | null {
    if (this.type() !== 'MULTIPLE_CHOICE') {
      return null;
    }
    return this.scoringProblems().join(' ') || null;
  }

  /**
   * Assembles the request the bank expects for the question as typed. The
   * scoring travels only when it is not the default (one correct option, no
   * penalty), so a plain question keeps the key it always had. An open answer
   * without rubric sends no `criterion` at all: the bank stores it empty.
   * @returns the create/update payload of the question
   */
  buildRequest(): TheoryItemRequest {
    const type = this.type();
    let payload: unknown = {};
    let criterion: unknown = {};

    switch (type) {
      case 'MULTIPLE_CHOICE': {
        const mode = this.mcMode();
        const correct = this.correctOptions();
        payload = {
          options: this.mcOptions().map(o => o.trim()),
          ...(this.mcMultipleAnswers() ? { multipleAnswers: true } : {}),
        };
        criterion = {
          correctIndex: correct[0] ?? 0,
          ...(mode === 'WEIGHTED' ? { weights: this.mcWeights() } : {}),
          ...(mode === 'ALL_OR_NOTHING' || mode === 'PARTIAL_WRONG_CANCELS'
            ? { correctIndexes: correct }
            : {}),
          ...this.scoringField(mode),
        };
        break;
      }
      case 'TRUE_FALSE':
        payload = {};
        criterion = { correctValue: this.tfCorrectValue(), ...this.scoringField() };
        break;
      case 'MATCHING':
        payload = {
          left: this.matchingLeft().map(i => i.trim()),
          right: this.matchingRight().map(i => i.trim()),
        };
        criterion = {
          pairs: this.matchingPairs().map(p => ({
            left: p.left.trim(),
            right: p.right.trim(),
          })),
        };
        break;
      case 'ORDERING':
        payload = { items: this.orderingItems().map(i => i.trim()) };
        criterion = { order: this.orderingItems().map(i => i.trim()) };
        break;
      case 'SHORT_ANSWER':
        payload = {};
        criterion = {
          answers: this.saAnswers()
            .map(a => a.trim())
            .filter(a => a !== ''),
        };
        break;
      case 'NUMERIC':
        payload = {};
        criterion = {
          expected_value: Number(this.numExpectedValue().trim()),
          tolerance: Number(this.numTolerance().trim() || '0'),
        };
        break;
      case 'MISSING_WORD':
        payload = {
          text: this.mwText().trim(),
          gaps: this.mwGaps().map(g => ({
            options: g.options.map(o => o.trim()),
          })),
        };
        criterion = {
          gaps: this.mwGaps().map(g => ({
            correct_index: g.correctIndex,
          })),
        };
        break;
      case 'OPEN_ANSWER': {
        const rubric = this.openRubric().trim();
        payload = { instructions: this.openInstructions().trim() } satisfies OpenAnswerPayload;
        criterion = rubric ? ({ rubric } satisfies OpenAnswerCriterion) : undefined;
        break;
      }
    }

    return {
      statement: this.statement().trim(),
      type,
      payload,
      ...(criterion === undefined ? {} : { criterion }),
    };
  }

  /** The zero-based correct options of the chosen mode, in order. */
  private correctOptions(): number[] {
    switch (this.mcMode()) {
      case 'SINGLE':
        return [this.mcCorrectIndex()];
      case 'WEIGHTED':
        return this.mcWeights().flatMap((w, i) => (w > 0 ? [i] : []));
      default:
        return [...this.mcCorrectSet()].sort((a, b) => a - b);
    }
  }

  /**
   * The `scoring` of the key, or nothing when it is the default.
   * @param mode the multiple-choice mode; none for true/false
   */
  private scoringField(mode?: MultipleChoiceScoringMode): { scoring?: QuestionScoring } {
    const penalty = this.penalty();
    if ((mode === undefined || mode === 'SINGLE') && !penalty) {
      return {};
    }
    return {
      scoring: { ...(mode ? { mode } : {}), floor: penalty ? PENALTY_FLOOR : 0 },
    };
  }

  /** Why the multiple-choice grading cannot be sent, naming the options at fault. */
  private scoringProblems(): string[] {
    switch (this.mcMode()) {
      case 'SINGLE':
        return [];
      case 'WEIGHTED':
        return this.weightProblems();
      default:
        return this.mcCorrectSet().length === 0 ? ['Marcá al menos una opción correcta.'] : [];
    }
  }

  private weightProblems(): string[] {
    const outOfRange = this.mcWeights().flatMap((w, i) => (isValidWeight(w) ? [] : [i + 1]));
    if (outOfRange.length === 1) {
      return [
        `El peso de la opción ${outOfRange[0]} tiene que ser un número entero entre -100 y 100 %.`,
      ];
    }
    if (outOfRange.length > 1) {
      return [
        `Los pesos de las opciones ${joinPositions(outOfRange)} tienen que ser números enteros ` +
          'entre -100 y 100 %.',
      ];
    }
    if (this.mcPositiveWeightsSum() !== 100) {
      return [
        `Las opciones correctas suman ${this.mcPositiveWeightsSum()} % y tienen que sumar 100 %.`,
      ];
    }
    return [];
  }
}
