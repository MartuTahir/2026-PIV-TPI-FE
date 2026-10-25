/**
 * How the value of one global parameter is presented to the admin: Spanish
 * labels for the properties of an object value, plus the unit and sign shown
 * next to every number. Only parameters whose presentation is documented in
 * `PARAMETROS.md` appear here; any other one falls back to a generic rendering.
 */
export interface ParameterValueDisplay {
  /** Spanish label of each property of an object value; its order is the display order. */
  readonly entryLabels?: Readonly<Record<string, string>>;
  /** Unit shown after every number, e.g. "XP" or "%". */
  readonly unit?: string;
  /** Sign shown before every number, e.g. "±" for a tolerance. */
  readonly prefix?: string;
  /** List the entries from the lowest value to the highest (difficulties go by the XP they grant). */
  readonly sortByValue?: boolean;
}

/** Presentation of the global parameters, by key. */
export const PARAMETER_VALUE_DISPLAY: Readonly<Record<string, ParameterValueDisplay>> = {
  'PAR-01': {
    entryLabels: { easy: 'Fácil', medium: 'Medio', hard: 'Difícil' },
    unit: 'XP',
    sortByValue: true,
  },
  'PAR-02': {
    entryLabels: { low: 'Baja', medium: 'Media', high: 'Alta' },
    unit: 'XP',
    sortByValue: true,
  },
  'PAR-03': {
    entryLabels: { mandatory: 'Obligatorio', optional: 'Opcional' },
    unit: 'monedas',
  },
  'PAR-04': { prefix: '±', unit: '%' },
  'PAR-05': { prefix: '±', unit: '%' },
  'PAR-06': { unit: 'monedas' },
  'PAR-07': {
    entryLabels: {
      avatarBorder: 'Borde de avatar',
      badgeGlow: 'Brillo de insignia',
      titleColor: 'Color de título',
    },
    unit: 'monedas',
  },
  'PAR-08': { unit: 'XP' },
  'PAR-09': {
    entryLabels: {
      level_1: 'Nivel 1',
      level_2: 'Nivel 2',
      level_3: 'Nivel 3',
      level_4: 'Nivel 4',
      level_5: 'Nivel 5',
    },
    unit: 'XP',
  },
  'PAR-10': { unit: '%' },
  'PAR-11': { unit: '%' },
  // Backoffice V31 renamed the keys to snake_case; initialLives/maxLives stay for older history rows.
  'PAR-12': {
    entryLabels: {
      initial_lives: 'Vidas iniciales',
      max_lives: 'Vidas máximas',
      initialLives: 'Vidas iniciales',
      maxLives: 'Vidas máximas',
    },
  },
  'PAR-13': { unit: 'intentos' },
  // Skill Hub names the average key `average`; `promedio` is the legacy name of V2.
  'PAR-14': {
    entryLabels: { average: 'Promedio', promedio: 'Promedio', dimension: 'Por dimensión' },
    prefix: '±',
  },
  'PAR-15': { unit: '' },
  'PAR-16': { unit: 'años' },
  'PAR-17': { unit: 'días' },
  'PAR-18': { unit: 'respuestas' },
  'PAR-19': { unit: '%' },
  'PAR-20': { unit: 'h' },
  'PAR-22': { unit: 'desafíos/día' },
  'PAR-23': { unit: 'min' },
  'PAR-24': { unit: 'min' },
};

/**
 * Looks a key up in a record without reaching inherited members, so a key such
 * as "constructor" coming from the backend never resolves to `Object.prototype`.
 */
export function ownValue<T>(record: Readonly<Record<string, T>>, key: string): T | undefined {
  return Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined;
}

/**
 * Turns a technical property name into a readable label: "initialLives" and
 * "initial_lives" both become "Initial lives". Used when a parameter has no
 * Spanish label for that property.
 */
export function humanizeEntryKey(key: string): string {
  const level = /^level_(\d+)$/.exec(key);
  if (level) {
    return `Nivel ${level[1]}`;
  }
  const words = key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
