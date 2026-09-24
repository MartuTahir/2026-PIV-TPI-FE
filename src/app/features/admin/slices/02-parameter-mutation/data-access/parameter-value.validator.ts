/**
 * Client-side pre-check for the new value of a global parameter.
 *
 * This mirrors `GlobalParameterServiceImpl#validateParameterValue` in the
 * backend (feature/us-01-parametros) key by key, so the admin gets instant
 * feedback instead of waiting for a round trip. The backend remains the
 * source of truth: a mismatch here never blocks a save on its own, the real
 * 400/422 response from the API is what is authoritative (handled by the
 * network-mutation task of this slice, not yet built).
 *
 * Keep this file in sync manually if the backend rules change; there is no
 * shared contract package between the two repos today.
 */

const PERCENTAGE_KEYS: ReadonlySet<string> = new Set(['PAR-04', 'PAR-05', 'PAR-10', 'PAR-11']);
const POSITIVE_INTEGER_KEYS: ReadonlySet<string> = new Set([
  'PAR-08',
  'PAR-13',
  'PAR-16',
  'PAR-17',
  'PAR-18',
]);
const LEVEL_CURVE_KEYS: ReadonlySet<string> = new Set(['PAR-09']);
const MAP_STRUCTURE_KEYS: ReadonlySet<string> = new Set(['PAR-01', 'PAR-02', 'PAR-14']);

/**
 * Validates the new value for a parameter key.
 *
 * @param key parameter identifier, e.g. "PAR-13"
 * @param value already-parsed value (see `parseParameterValueInput`)
 * @returns an error message, or an empty string when the value is valid
 */
export function validateParameterValue(key: string, value: unknown): string {
  if (value === null || value === undefined) {
    return 'El valor del parámetro no puede ser nulo.';
  }

  if (PERCENTAGE_KEYS.has(key)) {
    return validatePercentage(key, value);
  }
  if (POSITIVE_INTEGER_KEYS.has(key)) {
    return validatePositiveInteger(key, value);
  }
  if (LEVEL_CURVE_KEYS.has(key)) {
    return validateLevelCurve(key, value);
  }
  if (MAP_STRUCTURE_KEYS.has(key)) {
    return validateMapStructure(key, value);
  }
  return '';
}

/**
 * Parses the raw JSON text the admin typed into the value field.
 *
 * @param rawInput the textarea content
 * @returns the parsed value, or an error message under `error` when the text
 *   is not valid JSON
 */
export function parseParameterValueInput(
  rawInput: string,
): { value: unknown; error: '' } | { value: undefined; error: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { value: undefined, error: 'El valor es obligatorio.' };
  }
  try {
    return { value: JSON.parse(trimmed) as unknown, error: '' };
  } catch {
    return {
      value: undefined,
      error: 'El valor debe ser JSON válido (ej: 5, "texto" o {"clave": 1}).',
    };
  }
}

function validatePercentage(key: string, value: unknown): string {
  const num = requireNumeric(key, value);
  if (typeof num !== 'number') {
    return num;
  }
  return num < 0 || num > 100 ? `El valor para ${key} debe ser un porcentaje entre 0 y 100.` : '';
}

function validatePositiveInteger(key: string, value: unknown): string {
  const num = requireNumeric(key, value);
  if (typeof num !== 'number') {
    return num;
  }
  return num <= 0 || !Number.isInteger(num)
    ? `El valor para ${key} debe ser un número entero mayor a 0.`
    : '';
}

function validateLevelCurve(key: string, value: unknown): string {
  if (Array.isArray(value)) {
    return value.length === 0 ? `La curva de niveles (${key}) no puede estar vacía.` : '';
  }
  if (isPlainObject(value)) {
    return Object.keys(value).length === 0
      ? `La curva de niveles (${key}) no puede estar vacía.`
      : '';
  }
  return `El formato para la curva de niveles (${key}) debe ser un array o mapa de niveles.`;
}

function validateMapStructure(key: string, value: unknown): string {
  if (!isPlainObject(value)) {
    return `El formato del valor para ${key} debe ser un objeto JSON o mapa válido.`;
  }
  return Object.keys(value).length === 0
    ? `La estructura del valor para ${key} no puede estar vacía.`
    : '';
}

/** Returns the numeric value, or an error message when it is not a number. */
function requireNumeric(key: string, value: unknown): number | string {
  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : `El tipo de dato para ${key} debe ser numérico.`;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
