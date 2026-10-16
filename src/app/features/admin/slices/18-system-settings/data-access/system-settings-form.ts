import { formatDate } from '@angular/common';

import {
  ReportLimits,
  SYSTEM_SETTING_KEYS,
  SystemSettingKey,
  SystemSettingValueMap,
  SystemSettings,
} from '../../../../../core/config/system-settings';

/** Longest report period the backend accepts (SystemSettingRules.MAX_PERIOD_DAYS). */
export const MAX_PERIOD_DAYS = 366;

/** Time zones offered first: the ones the platform's cohorts live in, plus UTC. */
export const TIME_ZONES: readonly string[] = [
  'America/Argentina/Cordoba',
  'America/Argentina/Buenos_Aires',
  'America/Montevideo',
  'America/Santiago',
  'America/Sao_Paulo',
  'America/Asuncion',
  'America/La_Paz',
  'America/Lima',
  'America/Bogota',
  'America/Mexico_City',
  'Europe/Madrid',
  'UTC',
];

/** Number locales offered, all supported by the backend JVM. */
export const NUMBER_LOCALES: readonly string[] = [
  'es-AR',
  'es-ES',
  'es-MX',
  'en-US',
  'en-GB',
  'pt-BR',
];

/** Date patterns offered, so the admin picks how a date looks instead of typing a pattern. */
export const DATE_TIME_FORMATS: readonly string[] = [
  'dd/MM/yyyy HH:mm',
  'dd/MM/yyyy',
  'd/M/yy HH:mm',
  'yyyy-MM-dd HH:mm',
  'dd-MM-yyyy HH:mm',
  'MM/dd/yyyy hh:mm a',
];

/** Reference instant of the previews: a two-digit day, month and hour show every pattern letter. */
export const PREVIEW_INSTANT = new Date(Date.UTC(2026, 9, 25, 17, 45));

/** Number the locale preview formats: thousands and decimals at once. */
export const PREVIEW_NUMBER = 1234567.89;

/** Fields of the report limits, as the form edits them. */
export type ReportLimitField = keyof ReportLimits;

/** The report limits as typed in the form: text until they are saved. */
export type ReportLimitsDraft = Record<ReportLimitField, string>;

/** Everything the form edits. */
export interface SystemSettingsDraft {
  language: string;
  timeZone: string;
  dateTimeFormat: string;
  numberLocale: string;
  reportLimits: ReportLimitsDraft;
}

/**
 * Places an error can show up: one per control, plus `reportLimits` for a rejection of the
 * three limits as a whole (the backend answers one 400 for SYS-05).
 */
export type SystemSettingsField = keyof SystemSettingsDraft | ReportLimitField;

/** Translation key of each field's error, when it has one. */
export type SystemSettingsErrors = Partial<Record<SystemSettingsField, string>>;

/** Starts the form from the active settings. */
export function toDraft(settings: SystemSettings): SystemSettingsDraft {
  const { minDays, defaultDays, maxDays } = settings.reportLimits;
  return {
    language: settings.language,
    timeZone: settings.timeZone,
    dateTimeFormat: settings.dateTimeFormat,
    numberLocale: settings.numberLocale,
    reportLimits: {
      minDays: String(minDays),
      defaultDays: String(defaultDays),
      maxDays: String(maxDays),
    },
  };
}

/** Keeps the saved value first in a list of choices when it is not one of the offered ones. */
export function withCurrent(choices: readonly string[], current: string): readonly string[] {
  return choices.includes(current) ? choices : [current, ...choices];
}

/**
 * Offset of a time zone at the reference instant, in the form `formatDate` takes ("-0300").
 * Falls back to UTC when the browser does not know the zone.
 */
export function zoneOffset(timeZone: string, instant: Date = PREVIEW_INSTANT): string {
  try {
    const name = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' })
      .formatToParts(instant)
      .find(part => part.type === 'timeZoneName')?.value;
    const match = /GMT([+-])(\d{2}):(\d{2})/.exec(name ?? '');
    return match ? `${match[1]}${match[2]}${match[3]}` : '+0000';
  } catch {
    return '+0000';
  }
}

/** How a date looks with a pattern and time zone; null when the pattern cannot be formatted. */
export function formatDatePreview(
  pattern: string,
  timeZone: string,
  locale: string,
): string | null {
  try {
    return formatDate(PREVIEW_INSTANT, pattern, locale, zoneOffset(timeZone));
  } catch {
    return null;
  }
}

/** How a number looks in a locale; null when the browser does not know the locale. */
export function formatNumberPreview(locale: string): string | null {
  try {
    return new Intl.NumberFormat(locale, { minimumFractionDigits: 2 }).format(PREVIEW_NUMBER);
  } catch {
    return null;
  }
}

const parseDays = (text: string): number | null => {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const days = Number(trimmed);
  return days >= 1 && days <= MAX_PERIOD_DAYS ? days : null;
};

/**
 * Checks the report limits the way the backend does (whole days between 1 and 366,
 * min ≤ default ≤ max), so the admin sees the problem before saving.
 */
export function validateReportLimits(draft: ReportLimitsDraft): SystemSettingsErrors {
  const errors: SystemSettingsErrors = {};
  const fields: ReportLimitField[] = ['minDays', 'defaultDays', 'maxDays'];
  for (const field of fields) {
    if (parseDays(draft[field]) === null) {
      errors[field] = 'admin.settings.errors.days';
    }
  }
  if (Object.keys(errors).length > 0) return errors;

  const min = Number(draft.minDays);
  const value = Number(draft.defaultDays);
  const max = Number(draft.maxDays);
  if (value < min) errors.defaultDays = 'admin.settings.errors.defaultBelowMin';
  if (value > max) errors.defaultDays = 'admin.settings.errors.defaultAboveMax';
  if (min > max) errors.maxDays = 'admin.settings.errors.maxBelowMin';
  return errors;
}

/** One pending PUT: the key and the value it sends. */
export interface SettingChange<K extends SystemSettingKey = SystemSettingKey> {
  key: K;
  field: keyof SystemSettingsDraft;
  value: SystemSettingValueMap[K];
}

/**
 * Lists the settings the admin changed, in key order. Call it only on a valid draft:
 * the report limits are read as numbers.
 */
export function changedSettings(
  draft: SystemSettingsDraft,
  saved: SystemSettings,
): SettingChange[] {
  const changes: SettingChange[] = [];
  if (draft.language !== saved.language) {
    changes.push({
      key: SYSTEM_SETTING_KEYS.language,
      field: 'language',
      value: draft.language,
    });
  }
  if (draft.timeZone !== saved.timeZone) {
    changes.push({ key: SYSTEM_SETTING_KEYS.timeZone, field: 'timeZone', value: draft.timeZone });
  }
  if (draft.dateTimeFormat !== saved.dateTimeFormat) {
    changes.push({
      key: SYSTEM_SETTING_KEYS.dateTimeFormat,
      field: 'dateTimeFormat',
      value: draft.dateTimeFormat,
    });
  }
  if (draft.numberLocale !== saved.numberLocale) {
    changes.push({
      key: SYSTEM_SETTING_KEYS.numberLocale,
      field: 'numberLocale',
      value: draft.numberLocale,
    });
  }
  const limits: ReportLimits = {
    minDays: Number(draft.reportLimits.minDays),
    defaultDays: Number(draft.reportLimits.defaultDays),
    maxDays: Number(draft.reportLimits.maxDays),
  };
  const savedLimits = saved.reportLimits;
  if (
    limits.minDays !== savedLimits.minDays ||
    limits.defaultDays !== savedLimits.defaultDays ||
    limits.maxDays !== savedLimits.maxDays
  ) {
    changes.push({ key: SYSTEM_SETTING_KEYS.reportLimits, field: 'reportLimits', value: limits });
  }
  return changes;
}

/** Whether the draft differs from the saved settings, valid or not. */
export function isDirty(draft: SystemSettingsDraft, saved: SystemSettings): boolean {
  const savedDraft = toDraft(saved);
  return (
    draft.language !== savedDraft.language ||
    draft.timeZone !== savedDraft.timeZone ||
    draft.dateTimeFormat !== savedDraft.dateTimeFormat ||
    draft.numberLocale !== savedDraft.numberLocale ||
    draft.reportLimits.minDays.trim() !== savedDraft.reportLimits.minDays ||
    draft.reportLimits.defaultDays.trim() !== savedDraft.reportLimits.defaultDays ||
    draft.reportLimits.maxDays.trim() !== savedDraft.reportLimits.maxDays
  );
}
