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
