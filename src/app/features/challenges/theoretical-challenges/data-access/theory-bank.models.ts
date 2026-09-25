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
};

/**
 * A question of the professor's bank with its current version, as returned by
 * `GET /api/theoretical-challenge/items` (`ItemResponseDto`).
 *
 * `payload` and `criterion` are free JSON whose shape depends on `type`; the
 * bank listing does not read them.
 */
export interface TheoryItem {
  itemId: number;
  itemVersionId: number;
  versionNumber: number;
  statement: string;
  type: TheoryItemType;
  payload: unknown;
  criterion: unknown;
  authorId: string;
  totalVersions: number;
  createdAt: string;
}

/**
 * Tells whether a raw value is one of the known question types.
 * @param value the value to check
 * @returns true when it is a {@link TheoryItemType}
 */
export const isTheoryItemType = (value: string): value is TheoryItemType =>
  (THEORY_ITEM_TYPES as readonly string[]).includes(value);

export interface MultipleChoicePayload {
  options: string[];
}

export interface MultipleChoiceCriterion {
  correctIndex: number;
}

export type TrueFalsePayload = Record<string, never>;

export interface TrueFalseCriterion {
  correctValue: boolean;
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
 * Payload sent to create (POST) or update (PUT) an item in the bank.
 */
export interface TheoryItemRequest {
  statement: string;
  itemType: TheoryItemType;
  type?: TheoryItemType;
  payload: unknown;
  criterion: unknown;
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
 * Known translation map for backend validation error codes.
 */
export const ERROR_TRANSLATIONS: Readonly<Record<string, string>> = {
  'Statement must not be blank': 'El enunciado no puede estar vacío',
  'item.type.required': 'El tipo de pregunta es obligatorio',
  'item.payload.required': 'La configuración del contenido es obligatoria',
  'item.criterion.required': 'El criterio de corrección es obligatorio',
  'item.payload.multipleChoice.atLeastTwoOptions': 'Debe ingresar al menos 2 opciones',
  'item.criterion.multipleChoice.invalidIndex': 'La opción correcta seleccionada no es válida',
  'item.payload.matching.leftRequired': 'Debe ingresar al menos un elemento a la izquierda',
  'item.payload.matching.rightRequired': 'Debe ingresar al menos un elemento a la derecha',
  'item.payload.matching.duplicateLeftElements':
    'Existen elementos duplicados en la columna izquierda',
  'item.payload.matching.duplicateRightElements':
    'Existen elementos duplicados en la columna derecha',
  'item.criterion.matching.pairsRequired': 'Debe definir los pares de correspondencia',
  'item.criterion.matching.duplicateLeft':
    'Un elemento izquierdo no puede asociarse a dos derechos',
  'item.criterion.matching.unknownLeftElement':
    'El par contiene un elemento izquierdo que no existe',
  'item.criterion.matching.unknownRightElement':
    'El par contiene un elemento derecho que no existe',
  'item.criterion.matching.unpairedLeftElement':
    'Todos los elementos izquierdos deben estar emparejados',
  'item.payload.ordering.atLeastTwoItems': 'Debe ingresar al menos 2 elementos para ordenar',
  'item.criterion.ordering.invalidOrder': 'El orden especificado no coincide con los elementos',
};

/**
 * Parses a backend 400 Bad Request error string into field-specific errors.
 *
 * Backend returns: "field1: message1; field2: message2"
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
  let hasSpecificFields = false;

  for (const part of parts) {
    const colonIndex = part.indexOf(':');
    if (colonIndex > 0) {
      const field = part.substring(0, colonIndex).trim();
      const message = part.substring(colonIndex + 1).trim();
      const translated = ERROR_TRANSLATIONS[message] ?? message;
      fieldErrors[field] = translated;
      hasSpecificFields = true;
    }
  }

  if (!hasSpecificFields) {
    return { fieldErrors, generalError: ERROR_TRANSLATIONS[rawMessage] ?? rawMessage };
  }

  return { fieldErrors };
}
