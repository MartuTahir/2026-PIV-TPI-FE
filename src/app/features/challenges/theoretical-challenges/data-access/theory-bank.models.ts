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
 * Shape of the field part of a backend problem (`statement`, `payload.options`,
 * `criterion.pairs`). Text such as "Item not found with id" is not a field.
 */
const FIELD_PATH = /^[A-Za-z_]\w*(\.\w+)*$/;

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
