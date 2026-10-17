/**
 * Platform-wide system settings (HU19, SYS-01..05), owned by the Backoffice.
 *
 * Wire contract (snake_case, the case converter maps it to camelCase):
 * - `GET /api/backoffice/system-settings` → `SystemSetting[]`, any signed-in user.
 * - `PUT /api/backoffice/system-settings/{key}` with `{ value }` → the updated `SystemSetting`,
 *   ADMIN only. An invalid value answers 400 with the ErrorApi body.
 */

/** Setting keys, by the name the front uses for each one. */
export const SYSTEM_SETTING_KEYS = {
  language: 'SYS-01',
  timeZone: 'SYS-02',
  dateTimeFormat: 'SYS-03',
  numberLocale: 'SYS-04',
  reportLimits: 'SYS-05',
} as const;

export type SystemSettingKey = (typeof SYSTEM_SETTING_KEYS)[keyof typeof SYSTEM_SETTING_KEYS];

/** Languages the platform ships dictionaries for (SYS-01). */
export type SystemLanguage = 'es' | 'en';

/** Date range limits of the reports, in days (SYS-05). */
export interface ReportLimits {
  minDays: number;
  defaultDays: number;
  maxDays: number;
}

/** One setting as the backend returns it. */
export interface SystemSetting {
  /** Setting identifier, e.g. "SYS-03". */
  key: string;
  /** Current value: text for SYS-01..04, an object for SYS-05. */
  value: unknown;
  /** Current version, incremented on every change. */
  version: number;
}

/** One setting with its value typed by its key, as `PUT /system-settings/{key}` answers it. */
export interface TypedSystemSetting<K extends SystemSettingKey> extends SystemSetting {
  key: K;
  value: SystemSettingValueMap[K];
}

/** The settings already typed, one field per key. */
export interface SystemSettings {
  language: SystemLanguage;
  timeZone: string;
  /** Date and time pattern, in Angular `DatePipe` syntax. */
  dateTimeFormat: string;
  /** Locale used to format numbers, e.g. "es-AR". */
  numberLocale: string;
  reportLimits: ReportLimits;
}

/** The value type each key accepts in `PUT /system-settings/{key}`. */
export interface SystemSettingValueMap {
  'SYS-01': SystemLanguage;
  'SYS-02': string;
  'SYS-03': string;
  'SYS-04': string;
  'SYS-05': ReportLimits;
}

/**
 * Values used while the settings have not arrived (signed out, loading or a failed request),
 * and for any key that comes back missing or invalid. They match the seed of the backend.
 */
export const DEFAULT_SYSTEM_SETTINGS: SystemSettings = {
  language: 'es',
  timeZone: 'America/Argentina/Cordoba',
  dateTimeFormat: 'dd/MM/yyyy HH:mm',
  numberLocale: 'es-AR',
  reportLimits: { minDays: 7, defaultDays: 30, maxDays: 180 },
};

const isNonBlankString = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;

/** An IANA time zone `Intl` accepts; any other one makes the date formatters throw. */
const isTimeZone = (value: unknown): value is string => {
  if (!isNonBlankString(value)) return false;
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: value });
    return true;
  } catch {
    return false;
  }
};

/** A locale tag `Intl` supports; a malformed one makes the number formatters throw. */
const isNumberLocale = (value: unknown): value is string => {
  if (!isNonBlankString(value)) return false;
  try {
    return Intl.NumberFormat.supportedLocalesOf([value]).length > 0;
  } catch {
    return false;
  }
};

const isLanguage = (value: unknown): value is SystemLanguage => value === 'es' || value === 'en';

const isPositiveInteger = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value > 0;

const isReportLimits = (value: unknown): value is ReportLimits => {
  if (typeof value !== 'object' || value === null) return false;
  const { minDays, defaultDays, maxDays } = value as Partial<ReportLimits>;
  return (
    isPositiveInteger(minDays) &&
    isPositiveInteger(defaultDays) &&
    isPositiveInteger(maxDays) &&
    minDays <= defaultDays &&
    defaultDays <= maxDays
  );
};

/**
 * Types the list the backend returns. Each key falls back to its default on its own,
 * so one bad value never hides the others.
 */
export function toSystemSettings(entries: readonly SystemSetting[] | undefined): SystemSettings {
  // A body that is not a list (e.g. wrapped in an object) counts as nothing arrived.
  const list: readonly SystemSetting[] = Array.isArray(entries)
    ? (entries as readonly SystemSetting[])
    : [];
  const byKey = new Map(list.map(entry => [entry.key, entry.value]));
  const pick = <T>(
    key: SystemSettingKey,
    isValid: (value: unknown) => value is T,
    fallback: T,
  ): T => {
    const value = byKey.get(key);
    return isValid(value) ? value : fallback;
  };

  return {
    language: pick(SYSTEM_SETTING_KEYS.language, isLanguage, DEFAULT_SYSTEM_SETTINGS.language),
    timeZone: pick(SYSTEM_SETTING_KEYS.timeZone, isTimeZone, DEFAULT_SYSTEM_SETTINGS.timeZone),
    dateTimeFormat: pick(
      SYSTEM_SETTING_KEYS.dateTimeFormat,
      isNonBlankString,
      DEFAULT_SYSTEM_SETTINGS.dateTimeFormat,
    ),
    numberLocale: pick(
      SYSTEM_SETTING_KEYS.numberLocale,
      isNumberLocale,
      DEFAULT_SYSTEM_SETTINGS.numberLocale,
    ),
    reportLimits: pick(
      SYSTEM_SETTING_KEYS.reportLimits,
      isReportLimits,
      DEFAULT_SYSTEM_SETTINGS.reportLimits,
    ),
  };
}
