/**
 * Question types of the theory bank, as the theoretical-challenge service
 * names them (`ItemType`).
 */
export const THEORY_ITEM_TYPES = [
  'MULTIPLE_CHOICE',
  'TRUE_FALSE',
  'MATCHING',
  'ORDERING',
  'SHORT_ANSWER',
  'NUMERIC',
  'MISSING_WORD',
  'RANDOM_MATCHING',
  'OPEN_ANSWER',
  'CLOZE',
  'CALCULATED',
  'CALCULATED_SIMPLE',
  'CALCULATED_MULTIPLE_CHOICE',
] as const;

/**
 * One question type of the theory bank.
 */
export type TheoryItemType = (typeof THEORY_ITEM_TYPES)[number];

/**
 * User-facing label of each question type.
 */
export const THEORY_ITEM_TYPE_LABELS: Readonly<Record<TheoryItemType, string>> = {
  MULTIPLE_CHOICE: 'Opción múltiple',
  TRUE_FALSE: 'Verdadero o falso',
  MATCHING: 'Emparejamiento',
  ORDERING: 'Ordenamiento',
  SHORT_ANSWER: 'Respuesta corta',
  NUMERIC: 'Numérica',
  MISSING_WORD: 'Palabra faltante',
  RANDOM_MATCHING: 'Emparejamiento aleatorio',
  OPEN_ANSWER: 'Respuesta abierta',
  CLOZE: 'Respuestas anidadas (Cloze)',
  CALCULATED: 'Calculada',
  CALCULATED_SIMPLE: 'Calculada simple',
  CALCULATED_MULTIPLE_CHOICE: 'Calculada de opción múltiple',
};

/**
 * A question of the professor's bank with its current version: the fields
 * that both the listing and the single-question endpoints return.
 */
export interface TheoryItemBase {
  itemId: number;
  itemVersionId: number;
  versionNumber: number;
  statement: string;
  type: TheoryItemType;
  authorId: string;
  totalVersions: number;
  createdAt: string;
}

/**
 * A question of the professor's bank with its current version, as listed by
 * `GET /api/theoretical-challenge/items` (`ItemSummaryResponse`). The listing
 * never carries the payload nor the correction key (HU58).
 */
export interface TheoryItemSummary extends TheoryItemBase {
  /**
   * Number of quizzes that hold a copy of this question (HU50). Composing a
   * quiz copies each question, so editing it in the bank does not change them.
   */
  usedInContents: number;
}

/**
 * A single question with its content, as returned by
 * `GET /api/theoretical-challenge/items/{itemId}` (`ItemResponseDto`), which
 * the editor reads. It does not carry the usage count, which only the listing
 * computes.
 *
 * `payload` and `criterion` are free JSON whose shape depends on `type`.
 */
export interface TheoryItem extends TheoryItemBase {
  payload: unknown;
  criterion: unknown;
}

/** Questions per page the bank asks for; the service accepts 1 to 50. */
export const BANK_PAGE_SIZE = 10;

/** Questions per page of the bank page: eight rows fit the screen without scrolling. */
export const BANK_LIST_PAGE_SIZE = 8;

/** Longest search text the service accepts for the bank (`q`). */
export const BANK_SEARCH_MAX_LENGTH = 100;

/** Snake_case wire values for `sort=field,dir`; the interceptor does not convert query parameters. */
export const BANK_SORT_FIELDS = [
  'item_id',
  'statement',
  'type',
  'version_number',
  'updated_at',
] as const;

/** One field the service can order the bank by. */
export type BankSortField = (typeof BANK_SORT_FIELDS)[number];

/** Order the bank is listed in. `updated_at` is when the current version was created. */
export interface BankSort {
  field: BankSortField;
  direction: 'asc' | 'desc';
}

/**
 * One page of a server-side paginated listing (`PageResponseDto`). `page` is
 * zero-based. The shape is the service's own, not the app-wide
 * `PaginatedResponse` envelope.
 */
export interface BankPage<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/**
 * Tells whether a raw value is one of the known question types.
 * @param value the value to check
 * @returns true when it is a {@link TheoryItemType}
 */
export const isTheoryItemType = (value: string): value is TheoryItemType =>
  (THEORY_ITEM_TYPES as readonly string[]).includes(value);

/**
 * How a multiple-choice question is graded (`scoring.mode`, the service's
 * `ScoringMode`).
 * - `SINGLE`: one correct option.
 * - `WEIGHTED`: the weights of the marked options add up; the right ones
 *   add up to 100 % and the wrong ones may take away as much as wanted.
 * - `ALL_OR_NOTHING`: 100 % only for exactly the right ones.
 * - `PARTIAL_WRONG_CANCELS`: each right one adds its share, a wrong one cancels.
 */
export type MultipleChoiceScoringMode =
  'SINGLE' | 'WEIGHTED' | 'ALL_OR_NOTHING' | 'PARTIAL_WRONG_CANCELS';

/** `scoring.floor` that makes a wrong answer take away what the question is worth. */
export const PENALTY_FLOOR = -100;

/**
 * How a question is graded, inside its `criterion`. Without it, a question
 * is graded as before: one correct option (or by its weights) and a wrong
 * answer is worth 0. A blank answer is always worth 0.
 */
export interface QuestionScoring {
  mode?: MultipleChoiceScoringMode;
  /** The worst a wrong answer can score, in percent: 0 or {@link PENALTY_FLOOR}. */
  floor?: number;
}

export interface MultipleChoicePayload {
  options: string[];
  /** Whether the student marks several options instead of choosing one. */
  multipleAnswers?: boolean;
}

export interface MultipleChoiceCriterion {
  correctIndex?: number;
  /** The right options of `ALL_OR_NOTHING` and `PARTIAL_WRONG_CANCELS`. */
  correctIndexes?: number[];
  /** One weight per option, in percent, for `WEIGHTED`. */
  weights?: number[];
  scoring?: QuestionScoring;
}

export type TrueFalsePayload = Record<string, never>;

export interface TrueFalseCriterion {
  correctValue: boolean;
  scoring?: QuestionScoring;
}

export interface MatchingPair {
  left: string;
  right: string;
}

export interface MatchingPayload {
  left: string[];
  right: string[];
}

export interface MatchingCriterion {
  pairs: MatchingPair[];
}

export interface OrderingPayload {
  items: string[];
}

export interface OrderingCriterion {
  order: string[];
}

/**
 * `OPEN_ANSWER` (HU13): the instructions the student reads. The statement
 * travels apart, in `statement`, as in every other type.
 */
export interface OpenAnswerPayload {
  instructions: string;
}

/**
 * `OPEN_ANSWER` (HU13): the optional rubric. It guides the professor who
 * grades the answer and never reaches the student.
 */
export interface OpenAnswerCriterion {
  rubric?: string;
}

/** The subtypes a blank of a `CLOZE` question can have in this front (the service accepts more). */
export const CLOZE_BLANK_TYPES = [
  'MULTIPLE_CHOICE',
  'TRUE_FALSE',
  'SHORT_ANSWER',
  'NUMERIC',
] as const;

/** One subtype a blank of a `CLOZE` question can have. */
export type ClozeBlankType = (typeof CLOZE_BLANK_TYPES)[number];

/** User-facing label of each subtype of a blank. */
export const CLOZE_BLANK_TYPE_LABELS: Readonly<Record<ClozeBlankType, string>> = {
  MULTIPLE_CHOICE: 'Opción múltiple',
  TRUE_FALSE: 'Verdadero o falso',
  SHORT_ANSWER: 'Respuesta corta',
  NUMERIC: 'Numérica',
};

/** The marker of one blank in the text of a `CLOZE` question. */
export const CLOZE_BLANK = '___';

/** Points a `CLOZE` question adds up to: the professor shares them among the blanks. */
export const CLOZE_TOTAL_POINTS = 100;

/**
 * The payload of one blank, which the student sees. Only a multiple-choice
 * blank carries its options; the rest are empty.
 */
export interface ClozeBlankPayload {
  options?: string[];
}

/**
 * The payload of a `CLOZE` question (HU40): the text with one `___` per blank,
 * in order, and one payload per blank.
 */
export interface ClozePayload {
  text: string;
  blanks: { payload: ClozeBlankPayload }[];
}

/**
 * The key of one blank of a `CLOZE` question: its subtype, its points and the
 * subtype's own key. Only the professor sees it.
 */
export type ClozeBlankKey =
  | { type: 'MULTIPLE_CHOICE'; points: number; criterion: { correctIndex: number } }
  | { type: 'TRUE_FALSE'; points: number; criterion: { correctValue: boolean } }
  | { type: 'SHORT_ANSWER'; points: number; criterion: { answers: string[] } }
  | { type: 'NUMERIC'; points: number; criterion: { expectedValue: number; tolerance: number } };

/** The criterion of a `CLOZE` question: its points and the key of every blank. */
export interface ClozeCriterion {
  totalPoints: number;
  blanks: ClozeBlankKey[];
}

/**
 * Number of blanks in a `CLOZE` text: each `___`.
 * @param text the text of the question
 * @returns how many blanks it has
 */
export const countClozeBlanks = (text: string): number => text.split(CLOZE_BLANK).length - 1;

/**
 * Splits a `CLOZE` text around its blanks: one part more than blanks.
 * @param text the text of the question
 * @returns the text parts, in order
 */
export const splitClozeText = (text: string): string[] => text.split(CLOZE_BLANK);

/** Most variables a calculated question declares (`CalculatedDefinitionRules`). */
export const CALCULATED_MAX_VARIABLES = 10;

/** Longest formula a calculated question accepts. */
export const CALCULATED_MAX_FORMULA_LENGTH = 500;

/** Fewest distractors a `CALCULATED_MULTIPLE_CHOICE` question generates. */
export const CALCULATED_DISTRACTOR_MIN = 2;

/** Most distractors a `CALCULATED_MULTIPLE_CHOICE` question generates. */
export const CALCULATED_DISTRACTOR_MAX = 5;

/** Distractors generated when the professor says nothing. */
export const CALCULATED_DISTRACTOR_DEFAULT = 3;

/** The kinds of value a calculated variable can take. */
export const CALCULATED_VARIABLE_TYPES = ['INTEGER', 'DECIMAL'] as const;

/** One kind of value a calculated variable can take. */
export type CalculatedVariableType = (typeof CALCULATED_VARIABLE_TYPES)[number];

/** User-facing label of each kind of calculated variable. */
export const CALCULATED_VARIABLE_TYPE_LABELS: Readonly<Record<CalculatedVariableType, string>> = {
  INTEGER: 'Entera',
  DECIMAL: 'Decimal',
};

/**
 * Names the formula reads as a function or a constant (the built-ins of
 * exp4j). A variable cannot take them: the formula would read it as that
 * function or constant.
 */
export const CALCULATED_RESERVED_NAMES: readonly string[] = [
  'sin',
  'cos',
  'tan',
  'cot',
  'asin',
  'acos',
  'atan',
  'sinh',
  'cosh',
  'tanh',
  'abs',
  'sqrt',
  'cbrt',
  'floor',
  'ceil',
  'log',
  'log10',
  'log2',
  'log1p',
  'exp',
  'expm1',
  'signum',
  'pow',
  'pi',
  'e',
  'π',
  'φ',
];

/**
 * One variable of a calculated question, as the professor declares it. Each
 * time the question is answered the service draws a value between `min` and
 * `max`. `type` is required by `CALCULATED` and `CALCULATED_MULTIPLE_CHOICE`;
 * `CALCULATED_SIMPLE` may leave it out, and then draws decimals.
 */
export interface CalculatedVariable {
  name: string;
  min: number;
  max: number;
  type?: CalculatedVariableType;
}

/** The payload of a calculated question as the professor sends it: its variables, never the formula. */
export interface CalculatedPayload {
  variables: CalculatedVariable[];
}

/**
 * The key of a calculated question. The formula uses the names of the
 * variables; `tolerance` is how far the student's number can be from the
 * result (`CALCULATED` and `CALCULATED_SIMPLE`); `distractorCount` how many
 * wrong options are generated (`CALCULATED_MULTIPLE_CHOICE`).
 */
export interface CalculatedCriterion {
  formula: string;
  tolerance?: number;
  distractorCount?: number;
}

export type ShortAnswerPayload = Record<string, never>;

export interface ShortAnswerCriterion {
  answers: string[];
}

export type NumericPayload = Record<string, never>;

export interface NumericCriterion {
  expected_value: number;
  tolerance: number;
}

export interface MissingWordGap {
  options: string[];
}

export interface MissingWordPayload {
  text: string;
  gaps: MissingWordGap[];
  interaction?: 'drag';
}

export interface MissingWordCriterionGap {
  correct_index: number;
}

export interface MissingWordCriterion {
  gaps: MissingWordCriterionGap[];
}

/**
 * Payload sent to create (POST) or update (PUT) an item in the bank.
 */
export interface TheoryItemRequest {
  statement: string;
  type: TheoryItemType;
  payload: unknown;
  /** Required by every type but `OPEN_ANSWER`, whose rubric is optional (HU13). */
  criterion?: unknown;
}

/**
 * Map of field keys (e.g. 'statement', 'payload.options', 'criterion.pairs') to their validation message.
 */
export type FieldErrors = Record<string, string>;

/**
 * Backend API error response format.
 */
export interface BackendErrorApi {
  timestamp?: string;
  status?: number;
  error?: string;
  message?: string;
}

/**
 * Spanish text of each validation key the theoretical-challenge service returns
 * for the editable question types (`ItemRequestDto` and its payload validators), and
 * of the 409s an edit can get (HU48, and HU52 for a question of a wizard quiz).
 * Each dot-separated code segment is snake_case; the interceptor does not convert message text.
 */
export const ERROR_TRANSLATIONS: Readonly<Record<string, string>> = {
  'item.statement.required': 'El enunciado no puede estar vacío',
  'item.type.required': 'El tipo de pregunta es obligatorio',
  'item.type.deferred': 'Este tipo de pregunta está diferido y todavía no se puede usar',
  'item.payload.required': 'La configuración del contenido es obligatoria',
  'item.criterion.required': 'El criterio de corrección es obligatorio',
  'item.payload.inconsistent': 'El contenido no corresponde al tipo de pregunta',
  'item.payload.multiple_choice.options_min_size': 'Debe ingresar al menos 2 opciones',
  'item.payload.multiple_choice.options_must_be_text': 'Todas las opciones deben ser texto',
  'item.payload.multiple_choice.options_duplicated': 'Hay opciones repetidas',
  'item.criterion.multiple_choice.correct_index_required': 'Debe marcar la opción correcta',
  'item.criterion.multiple_choice.correct_index_out_of_range':
    'La opción correcta seleccionada no es válida',
  'item.criterion.multiple_choice.scoring_mode_invalid': 'El modo de corrección no es válido',
  'item.criterion.multiple_choice.weights_must_be_array':
    'Los pesos de las opciones no son válidos',
  'item.criterion.multiple_choice.weights_count_mismatch': 'Tiene que haber un peso por opción',
  'item.criterion.multiple_choice.weights_out_of_range':
    'Cada peso tiene que ser un número entero entre -100 y 100 %',
  'item.criterion.multiple_choice.positive_weights_must_sum_100':
    'Las opciones correctas tienen que sumar 100 %',
  'item.criterion.multiple_choice.correct_indexes_required': 'Marcá al menos una opción correcta',
  'item.criterion.multiple_choice.correct_indexes_out_of_range':
    'Una opción marcada como correcta no existe o está repetida',
  'item.criterion.scoring.must_be_object': 'La configuración de corrección no es válida',
  'item.criterion.scoring.floor_invalid': 'La penalización tiene que ser 0 o -100 %',
  'item.payload.true_false.must_be_object': 'La configuración de verdadero o falso no es válida',
  'item.criterion.true_false.correct_value_required':
    'Debe elegir si la afirmación es verdadera o falsa',
  'item.payload.matching.elements_must_be_text': 'Todos los elementos deben ser texto',
  'item.payload.matching.left_required': 'Debe ingresar al menos un elemento a la izquierda',
  'item.payload.matching.right_required': 'Debe ingresar al menos un elemento a la derecha',
  'item.payload.matching.duplicate_left_elements':
    'Existen elementos duplicados en la columna izquierda',
  'item.payload.matching.duplicate_right_elements':
    'Existen elementos duplicados en la columna derecha',
  'item.criterion.matching.pairs_required': 'Debe definir los pares de correspondencia',
  'item.criterion.matching.duplicate_left':
    'Un elemento izquierdo no puede asociarse a dos derechos',
  'item.criterion.matching.unknown_left_element':
    'El par contiene un elemento izquierdo que no existe',
  'item.criterion.matching.unknown_right_element':
    'El par contiene un elemento derecho que no existe',
  'item.criterion.matching.unpaired_left_element':
    'Todos los elementos izquierdos deben estar emparejados',
  'item.payload.ordering.items_min_size': 'Debe ingresar al menos 2 elementos para ordenar',
  'item.payload.ordering.items_must_be_text': 'Todos los elementos deben ser texto',
  'item.payload.ordering.items_duplicated': 'Hay elementos repetidos',
  'item.criterion.ordering.order_required': 'Debe definir el orden correcto',
  'item.criterion.ordering.unknown_element': 'El orden contiene un elemento que no existe',
  'item.criterion.ordering.duplicate_element': 'El orden repite un elemento',
  'item.criterion.ordering.missing_element': 'Al orden le falta un elemento',
  'item.payload.open_answer.instructions_required': 'Falta la consigna',
  'item.criterion.open_answer.must_be_object': 'La rúbrica no es válida',
  'item.criterion.open_answer.rubric_must_be_text': 'La rúbrica tiene que ser texto',
  'item.payload.short_answer.must_be_object': 'La configuración de respuesta corta no es válida',
  'item.criterion.short_answer.answers_min_size': 'Debe ingresar al menos una respuesta válida',
  'item.criterion.short_answer.answers_must_be_text': 'Todas las respuestas deben ser texto',
  'item.criterion.short_answer.answers_must_not_be_blank':
    'Las respuestas no pueden estar en blanco',
  'item.payload.numeric.must_be_object': 'La configuración numérica no es válida',
  'item.criterion.numeric.expected_value_required': 'Debe ingresar un valor numérico esperado',
  'item.criterion.numeric.tolerance_required': 'Debe ingresar un margen de tolerancia',
  'item.criterion.numeric.tolerance_negative': 'La tolerancia no puede ser negativa',
  'item.payload.missing_word.interaction_invalid': 'El tipo de interacción no es válido',
  'item.payload.missing_word.text_required': 'El texto con marcadores de hueco es obligatorio',
  'item.payload.missing_word.gaps_min_size': 'Debe configurar al menos un hueco',
  'item.payload.missing_word.gaps_marker_mismatch':
    'La cantidad de marcadores ___ no coincide con los huecos configurados',
  'item.payload.missing_word.options_min_size': 'Cada hueco debe tener al menos 2 opciones',
  'item.criterion.missing_word.gaps_count_mismatch':
    'Los criterios de corrección no coinciden con los huecos',
  'item.criterion.missing_word.correct_index_out_of_range':
    'La opción correcta de un hueco está fuera de rango',
  'item.payload.drag_and_drop_image.image_url_required': 'Falta la imagen de fondo',
  'item.payload.drag_and_drop_image.image_url_invalid': 'La dirección de la imagen no es válida',
  // HU48: what an edit cannot do, and the option ids the service keeps per option.
  'item.edit.option_id_reused':
    'Una opción cambió a la vez su texto y si es correcta: ya es otra opción. Creá una pregunta nueva',
  'item.edit.teacher_review_in_immediate_content':
    'La pregunta está en un contenido de corrección inmediata y no puede pasar a corregirla un profesor',
  'item.payload.colliding_keys': 'El contenido trae el mismo dato dos veces',
  'item.criterion.colliding_keys': 'El criterio de corrección trae el mismo dato dos veces',
  'item.payload.option_ids.must_be_text':
    'Los identificadores de las opciones tienen que ser texto',
  'item.payload.option_ids.size_mismatch': 'Tiene que haber un identificador por opción',
  'item.payload.option_ids.blank': 'Hay una opción sin identificador',
  'item.payload.option_ids.too_long': 'Un identificador de opción es demasiado largo',
  'item.payload.option_ids.duplicated': 'Hay identificadores de opción repetidos',
  'item.payload.cloze.text_required': 'El texto con los huecos no puede estar vacío',
  'item.payload.cloze.blanks_mismatch': 'Tiene que haber una configuración por cada ___ del texto',
  'item.criterion.cloze.blanks_required': 'Tiene que haber al menos un hueco',
  'item.criterion.cloze.unsupported_subtype': 'El tipo de un hueco no es válido',
  'item.criterion.cloze.total_points_required': 'Falta el puntaje total',
  'item.criterion.cloze.points_required': 'Cada hueco necesita sus puntos',
  'item.criterion.cloze.points_must_be_positive':
    'Los puntos de cada hueco tienen que ser mayores que 0',
  'item.criterion.cloze.points_sum_mismatch': 'Los puntos de los huecos tienen que sumar el total',
  // Calculated questions (HU38): the payload declares the variables, the criterion holds the formula.
  'item.payload.calculated.must_be_object':
    'La configuración de la pregunta calculada no es válida',
  'item.payload.calculated.formula_must_be_in_criterion':
    'La fórmula va en el criterio de corrección, no en el contenido',
  'item.payload.calculated.variables_required': 'Tiene que declarar al menos una variable',
  'item.payload.calculated.too_many_variables': 'Puede tener como máximo 10 variables',
  'item.payload.calculated.variable_duplicated': 'Hay dos variables con el mismo nombre',
  'item.payload.calculated.variable_must_be_object':
    'Cada variable tiene que tener nombre, mínimo, máximo y tipo',
  'item.payload.calculated.variable_name_invalid':
    'El nombre de la variable no es válido: letras, números o guion bajo, sin empezar por número',
  'item.payload.calculated.variable_name_reserved':
    'Ese nombre está reservado para la fórmula (por ejemplo pi, e o sqrt)',
  'item.payload.calculated.variable_type_required': 'Elegí si la variable es entera o decimal',
  'item.payload.calculated.variable_type_invalid': 'El tipo de la variable no es válido',
  'item.payload.calculated.variable_range_invalid':
    'El mínimo tiene que ser un número menor que el máximo',
  'item.payload.calculated.variable_range_too_large':
    'Los límites de la variable son demasiado grandes (hasta 1.000.000.000)',
  'item.payload.calculated.variable_range_not_integer':
    'Una variable entera necesita límites enteros',
  'item.payload.calculated.variable_range_too_precise':
    'Una variable decimal admite hasta 2 decimales en sus límites',
  'item.payload.calculated.unused_variable_declared':
    'Hay variables declaradas que la fórmula no usa',
  'item.criterion.calculated.must_be_object': 'El criterio de la pregunta calculada no es válido',
  'item.criterion.calculated.formula_required': 'Falta la fórmula',
  'item.criterion.calculated.formula_too_long':
    'La fórmula es demasiado larga (hasta 500 caracteres)',
  'item.criterion.calculated.formula_invalid':
    'La fórmula no es válida: revisá los operadores y los paréntesis',
  'item.criterion.calculated.undeclared_variable_in_formula':
    'La fórmula usa una variable que no está declarada',
  'item.criterion.calculated.formula_not_finite_in_range':
    'La fórmula no da un número válido con algunos valores de las variables (por ejemplo, divide por cero)',
  'item.criterion.calculated.tolerance_required': 'Falta la tolerancia',
  'item.criterion.calculated.tolerance_negative': 'La tolerancia no puede ser negativa',
  'item.criterion.calculated.tolerance_positive_required':
    'Con resultados decimales, la tolerancia tiene que ser mayor que 0',
  'item.payload.calculated_simple.single_variable_only':
    'La calculada simple tiene que tener exactamente una variable',
  'item.criterion.calculated_simple.formula_not_linear':
    'La calculada simple tiene que ser lineal, de la forma a * x + b',
  'item.criterion.calculated_multiple_choice.distractor_count_invalid':
    'La cantidad de distractores tiene que ser un entero de 2 a 5',
  'item.criterion.calculated_multiple_choice.distractors_not_distinct':
    'No se pueden armar distractores distintos entre sí y del correcto: cambiá los rangos o la fórmula',
  // HU52 (CI-68): editing a question of a wizard quiz (HU78). The rules are the ones of the
  // composition, and option C: a question an open attempt already confirmed keeps its key.
  'content.wizard.multiple_choice_only':
    'La pregunta está en un cuestionario del mago y tiene que seguir siendo de opción múltiple',
  'content.wizard.min_options':
    'La pregunta está en un cuestionario del mago y necesita al menos 4 opciones',
  'content.wizard.single_correct':
    'La pregunta está en un cuestionario del mago: tiene que tener una sola opción correcta, sin puntaje parcial',
  'content.wizard.penalty_not_allowed':
    'La pregunta está en un cuestionario del mago: una respuesta incorrecta no puede restar puntos',
  'content.wizard.attempts_in_progress':
    'Hay alumnos que ya respondieron esta pregunta en un cuestionario del mago que todavía no terminaron: ' +
    'no se puede cambiar cómo se corrige hasta que terminen. Podés corregir los textos, o recomponer el ' +
    'desafío para usar la pregunta arreglada',
};

/**
 * The 409 of `FORWARD_ONLY` (HU74): the draft changes or drops an answer already saved. It
 * travels as `answers: attempt.navigation.forward_only`. It is not in {@link ERROR_TRANSLATIONS}
 * on purpose: the screens translate it with i18n, and `parseBackendError` leaves it as the key.
 */
export const FORWARD_ONLY_KEY = 'attempt.navigation.forward_only';

/**
 * The 422 of composing a wizard quiz in the arcade mode (HU74): it travels as
 * `presentation_mode: content.wizard.arcade_not_allowed`. Translated with i18n by the
 * composer, so it is not in {@link ERROR_TRANSLATIONS} either.
 */
export const WIZARD_ARCADE_KEY = 'content.wizard.arcade_not_allowed';

/**
 * Shape of the field part of a backend problem (`statement`, `payload.options`,
 * `criterion.pairs`). Text such as "Item not found with id" is not a field.
 */
const FIELD_PATH = /^[A-Za-z_]\w*(\[\d+\])?(\.\w+(\[\d+\])?)*$/;

/**
 * Parses a backend 400 Bad Request error string into field-specific errors.
 *
 * Backend returns: "field1: message1; field2: message2". A problem whose part
 * before the colon is not a field path is reported as a general error.
 *
 * @param error The HttpErrorResponse or unknown error object
 * @returns Parsed field errors dictionary and optional general error message
 */
export function parseBackendError(error: unknown): {
  fieldErrors: FieldErrors;
  generalError?: string;
} {
  const fieldErrors: FieldErrors = {};
  if (!error || typeof error !== 'object') {
    return { fieldErrors, generalError: 'Ocurrió un error inesperado al procesar la solicitud' };
  }

  const errObj = error as {
    error?: BackendErrorApi | string;
    message?: string;
    status?: number;
  };

  let rawMessage = '';
  if (typeof errObj.error === 'object' && errObj.error !== null && 'message' in errObj.error) {
    rawMessage = errObj.error.message ?? '';
  } else if (typeof errObj.error === 'string') {
    rawMessage = errObj.error;
  } else if (errObj.message) {
    rawMessage = errObj.message;
  }

  if (!rawMessage) {
    return { fieldErrors, generalError: 'Error de validación en el servidor' };
  }

  const parts = rawMessage
    .split(';')
    .map(p => p.trim())
    .filter(Boolean);
  const generalParts: string[] = [];

  for (const part of parts) {
    const colonIndex = part.indexOf(':');
    const field = colonIndex > 0 ? part.substring(0, colonIndex).trim() : '';
    if (FIELD_PATH.test(field)) {
      const message = part.substring(colonIndex + 1).trim();
      fieldErrors[field] = ERROR_TRANSLATIONS[message] ?? message;
    } else {
      generalParts.push(ERROR_TRANSLATIONS[part] ?? part);
    }
  }

  if (Object.keys(fieldErrors).length === 0) {
    return { fieldErrors, generalError: ERROR_TRANSLATIONS[rawMessage] ?? rawMessage };
  }

  return generalParts.length
    ? { fieldErrors, generalError: generalParts.join('; ') }
    : { fieldErrors };
}

/**
 * Whether the backend answered with one exact `field: key` problem.
 * @param error the error of the call
 * @param field the field the problem names, in snake_case as it travels
 * @param key the error key to look for
 * @returns true when that problem is among the ones the backend sent
 */
export function hasBackendProblem(error: unknown, field: string, key: string): boolean {
  return parseBackendError(error).fieldErrors[field] === key;
}
