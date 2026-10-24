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

const PERCENTAGE_KEYS: ReadonlySet<string> = new Set([
  'PAR-04',
  'PAR-05',
  'PAR-10',
  'PAR-11',
  'PAR-19',
]);
const POSITIVE_INTEGER_KEYS: ReadonlySet<string> = new Set([
  'PAR-08',
  'PAR-13',
  'PAR-16',
  'PAR-17',
  'PAR-18',
]);
const LEVEL_CURVE_KEYS: ReadonlySet<string> = new Set(['PAR-09']);
const DIFFICULTY_XP_KEYS: ReadonlySet<string> = new Set(['PAR-01', 'PAR-02']);
const MAP_STRUCTURE_KEYS: ReadonlySet<string> = new Set(['PAR-14']);
const NON_BLANK_STRING_KEYS: ReadonlySet<string> = new Set(['PAR-15']);

/** Base difficulties required by the backend and consumer microservices. */
export const BASE_DIFFICULTIES: ReadonlyMap<string, readonly string[]> = new Map([
  ['PAR-01', ['easy', 'medium', 'hard']],
  ['PAR-02', ['low', 'medium', 'high']],
]);

/** Roadmap reads a curve from 1 level; an empty one is rejected before this check. */
export const MIN_LEVEL_CURVE_COUNT = 1;
/** PRD: at most 10 levels per course (RF-NIV-04); the seeded curve has the 10 predefined ones (Tabla 4). */
export const MAX_LEVEL_CURVE_COUNT = 10;
export const MAX_LEVEL_XP = 1_000_000;

export const MAX_DIFFICULTIES = 10;
export const MAX_DIFFICULTY_XP = 10_000;

/** Valid name pattern: starts with a letter, max 32 chars of letters, digits or underscores. Supports unicode letters. */
const DIFFICULTY_NAME_PATTERN = /^[\p{L}][\p{L}0-9_]{0,31}$/u;

/** Inclusive integer ranges of the candidate parameters (hours, count and minutes). */
const INTEGER_RANGES: ReadonlyMap<string, { min: number; max: number }> = new Map([
  ['PAR-20', { min: 1, max: 168 }],
  ['PAR-22', { min: 1, max: 20 }],
  ['PAR-23', { min: 1, max: 120 }],
]);

/** Upper bound of a Java `int`, the backend type of the positive-integer parameters. */
const MAX_JAVA_INT = 2_147_483_647;

/**
 * Validates the new value for a parameter key.
 *
 * @param key parameter identifier, e.g. "PAR-13"
 * @param value the typed value the admin is about to save (number, text or object)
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
  if (DIFFICULTY_XP_KEYS.has(key)) {
    return validateDifficultyXp(key, value);
  }
  if (MAP_STRUCTURE_KEYS.has(key)) {
    return validateMapStructure(key, value);
  }
  if (NON_BLANK_STRING_KEYS.has(key)) {
    return validateNonBlankString(key, value);
  }
  const range = INTEGER_RANGES.get(key);
  if (range) {
    return validateIntegerRange(key, value, range.min, range.max);
  }
  return '';
}

function validatePercentage(key: string, value: unknown): string {
  const num = requireNumeric(key, value);
  if (typeof num !== 'number') {
    return num;
  }
  return num < 0 || num > 100 || !Number.isInteger(num)
    ? `El valor para ${key} debe ser un porcentaje entero entre 0 y 100.`
    : '';
}

function validatePositiveInteger(key: string, value: unknown): string {
  const num = requireNumeric(key, value);
  if (typeof num !== 'number') {
    return num;
  }
  return num <= 0 || num > MAX_JAVA_INT || !Number.isInteger(num)
    ? `El valor para ${key} debe ser un número entero mayor a 0.`
    : '';
}

function validateIntegerRange(key: string, value: unknown, min: number, max: number): string {
  const num = requireNumeric(key, value);
  if (typeof num !== 'number') {
    return num;
  }
  return num < min || num > max || !Number.isInteger(num)
    ? `El valor para ${key} debe ser un número entero entre ${min} y ${max}.`
    : '';
}

function validateNonBlankString(key: string, value: unknown): string {
  return typeof value === 'string' && value.trim() !== ''
    ? ''
    : `El valor para ${key} debe ser un texto no vacío.`;
}

function validateDifficultyXp(key: string, value: unknown): string {
  if (!isPlainObject(value)) {
    return `El formato del valor para ${key} debe ser un objeto JSON o mapa válido.`;
  }
  const entries = Object.entries(value);
  if (entries.length === 0) {
    return `La estructura del valor para ${key} no puede estar vacía.`;
  }
  if (entries.length > MAX_DIFFICULTIES) {
    return `El valor para ${key} permite como máximo ${MAX_DIFFICULTIES} dificultades.`;
  }

  const baseDiffs = BASE_DIFFICULTIES.get(key) ?? [];
  const existingKeysLower = new Set(entries.map(([k]) => k.toLowerCase()));
  for (const base of baseDiffs) {
    if (!existingKeysLower.has(base.toLowerCase())) {
      return `El valor para ${key} debe incluir las dificultades base: ${baseDiffs.join(', ')}.`;
    }
  }

  const seenXp = new Set<number>();
  for (const [diffKey, diffVal] of entries) {
    if (!DIFFICULTY_NAME_PATTERN.test(diffKey)) {
      return `El nombre de dificultad "${diffKey}" para ${key} debe comenzar con una letra y usar solo letras, números o guiones bajos (máximo 32 caracteres).`;
    }
    if (
      typeof diffVal !== 'number' ||
      !Number.isInteger(diffVal) ||
      diffVal < 0 ||
      diffVal > MAX_DIFFICULTY_XP
    ) {
      return `El XP de cada dificultad para ${key} debe ser un número entero entre 0 y 10.000.`;
    }
    if (seenXp.has(diffVal)) {
      return `Los valores de XP para ${key} deben ser distintos para cada dificultad.`;
    }
    seenXp.add(diffVal);
  }

  // Check that base difficulties have growing XP
  for (let i = 1; i < baseDiffs.length; i++) {
    const prevKey = Object.keys(value).find(
      k => k.toLowerCase() === baseDiffs[i - 1].toLowerCase(),
    );
    const currKey = Object.keys(value).find(k => k.toLowerCase() === baseDiffs[i].toLowerCase());
    if (prevKey && currKey) {
      const prevXp = value[prevKey];
      const currXp = value[currKey];
      if (typeof prevXp === 'number' && typeof currXp === 'number' && currXp <= prevXp) {
        return `El XP de las dificultades base para ${key} debe ser estrictamente creciente (${baseDiffs.join(' < ')}).`;
      }
    }
  }

  return '';
}

function validateLevelCurve(key: string, value: unknown): string {
  let xpList: number[];

  if (Array.isArray(value)) {
    if (value.length === 0) {
      return `La curva de niveles (${key}) no puede estar vacía.`;
    }
    xpList = [];
    const arrayValue: readonly unknown[] = value;
    for (const item of arrayValue) {
      let xp: unknown = item;
      if (isPlainObject(item) && 'xp' in item) {
        xp = item['xp'];
      }
      if (typeof xp !== 'number' || !Number.isInteger(xp) || xp < 0 || xp > MAX_LEVEL_XP) {
        return `El XP de cada nivel en ${key} debe ser un número entero entre 0 y 1.000.000.`;
      }
      xpList.push(xp);
    }
  } else if (isPlainObject(value)) {
    const entries = Object.entries(value);
    if (entries.length === 0) {
      return `La curva de niveles (${key}) no puede estar vacía.`;
    }

    const indexedEntries: { levelNum: number; xp: number }[] = [];
    for (const [lvlKey, lvlVal] of entries) {
      const numMatch = /(\d+)$/.exec(lvlKey);
      const levelNum = numMatch ? Number(numMatch[1]) : 0;
      if (
        typeof lvlVal !== 'number' ||
        !Number.isInteger(lvlVal) ||
        lvlVal < 0 ||
        lvlVal > MAX_LEVEL_XP
      ) {
        return `El XP de cada nivel en ${key} debe ser un número entero entre 0 y 1.000.000.`;
      }
      indexedEntries.push({ levelNum, xp: lvlVal });
    }

    indexedEntries.sort((a, b) => a.levelNum - b.levelNum);
    // Roadmap reads the level from its number and rejects a curve with gaps.
    if (indexedEntries.some((entry, index) => entry.levelNum !== index + 1)) {
      return `Los niveles de la curva (${key}) deben numerarse 1, 2, 3… sin saltos.`;
    }
    xpList = indexedEntries.map(e => e.xp);
  } else {
    return `El formato para la curva de niveles (${key}) debe ser un array o mapa de niveles.`;
  }

  if (xpList.length < MIN_LEVEL_CURVE_COUNT) {
    return `La curva de niveles (${key}) debe tener al menos ${MIN_LEVEL_CURVE_COUNT} niveles.`;
  }
  if (xpList.length > MAX_LEVEL_CURVE_COUNT) {
    return `La curva de niveles (${key}) permite como máximo ${MAX_LEVEL_CURVE_COUNT} niveles.`;
  }

  // Roadmap treats a curve that does not start at 0 as unavailable.
  if (xpList[0] !== 0) {
    return `El nivel 1 de la curva (${key}) debe empezar en 0 XP.`;
  }

  for (let i = 1; i < xpList.length; i++) {
    if (xpList[i] <= xpList[i - 1]) {
      return `El XP de la curva de niveles (${key}) debe ser estrictamente creciente de un nivel al siguiente.`;
    }
  }

  return '';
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
