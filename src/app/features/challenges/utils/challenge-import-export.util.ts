import { exceedsXpDecimals } from '../types/challenge-settings';
import { DESCRIPTION_HTML_MAX_LENGTH, normalizeDescription } from './challenge-html.util';

/** Values held by the challenge creation form and transferred by import/export. */
export interface ChallengeCreateFormValues {
  title: string;
  description: string;
  type: 'PRACTICAL' | 'THEORETICAL';
  difficulty: 'BASIC' | 'MEDIUM' | 'ADVANCED';
  retries: number;
  approvalThreshold: number;
  opensDate: string | null;
  opensTime: string | null;
  dueDate: string | null;
  dueTime: string | null;
  practicalType: string | null;
  language: string | null;
  timeLimitMinutes: number | null;
  onTimeLimit: 'SUBMIT' | 'CLOSE' | 'MARK_LATE' | null;
  gradingMode: 'AUTOMATIC' | 'MANUAL' | 'MIXED';
  itemsAllowed: boolean;
  scoreRounding: 'HALF_UP' | 'DOWN' | 'NONE';
  coins: number | null;
  xpMultiplier: number;
  tutorEnabled: boolean;
  evaluatorEnabled: boolean;
}

export interface ChallengeImportCatalogs {
  modalities: readonly string[];
  languages: readonly string[];
  retiredModalities?: readonly string[];
  retiredLanguages?: readonly string[];
  xpByDifficulty: Readonly<Record<string, number>>;
}

export interface ChallengeImportResult {
  ok: boolean;
  values: ChallengeCreateFormValues | null;
  warnings: string[];
  errors: string[];
}

interface ChallengeFileV1 {
  format: 'tpi.challenge-create/v1';
  title: string;
  description: string;
  type: 'PRACTICAL' | 'THEORETICAL';
  difficulty: 'BASIC' | 'MEDIUM' | 'ADVANCED';
  retries: number;
  approvalThreshold: number;
  opensDate: string | null;
  opensTime: string | null;
  dueDate: string | null;
  dueTime: string | null;
  practical: { language: string; practicalType: string } | null;
  settings: {
    timeLimitMinutes: number | null;
    onTimeLimit: 'SUBMIT' | 'CLOSE' | 'MARK_LATE' | null;
    gradingMode: 'AUTOMATIC' | 'MANUAL' | 'MIXED';
    itemsAllowed: boolean;
    scoreRounding: 'HALF_UP' | 'DOWN' | 'NONE';
    coins: number | null;
    xpPoints: number | null;
    xpMultiplier?: number;
    tutorEnabled?: boolean;
    evaluatorEnabled?: boolean;
  };
}

const difficultyXpKey: Record<ChallengeCreateFormValues['difficulty'], string> = {
  BASIC: 'easy',
  MEDIUM: 'medium',
  ADVANCED: 'hard',
};

/** Builds the portable v1 document and an ASCII-safe filename slug from form values. */
export function exportChallenge(formValue: ChallengeCreateFormValues): {
  json: string;
  filename: string;
} {
  const document: ChallengeFileV1 = {
    format: 'tpi.challenge-create/v1',
    title: formValue.title,
    description: formValue.description,
    type: formValue.type,
    difficulty: formValue.difficulty,
    retries: formValue.retries,
    approvalThreshold: formValue.approvalThreshold,
    opensDate: formValue.opensDate,
    opensTime: formValue.opensTime,
    dueDate: formValue.dueDate,
    dueTime: formValue.dueTime,
    practical:
      formValue.type === 'PRACTICAL' && formValue.language && formValue.practicalType
        ? { language: formValue.language, practicalType: formValue.practicalType }
        : null,
    settings: {
      timeLimitMinutes: formValue.timeLimitMinutes,
      onTimeLimit: formValue.onTimeLimit,
      gradingMode: formValue.gradingMode,
      itemsAllowed: formValue.itemsAllowed,
      scoreRounding: formValue.scoreRounding,
      coins: formValue.coins,
      xpPoints: null,
      xpMultiplier: Number(formValue.xpMultiplier.toFixed(2)),
      tutorEnabled: formValue.tutorEnabled,
      evaluatorEnabled: formValue.evaluatorEnabled,
    },
  };
  const slug =
    formValue.title
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'desafio';
  return { json: JSON.stringify(document, null, 2), filename: `${slug}.json` };
}

/** True only for real calendar dates: `2026-02-31` must not be normalised to March. */
function isCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

/** Validates an imported v1 document atomically; errors always return null values. */
export function parseImport(
  text: string,
  catalogs: ChallengeImportCatalogs,
): ChallengeImportResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, values: null, warnings, errors: ['challengeCreate.io.errors.invalidJson'] };
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      ok: false,
      values: null,
      warnings,
      errors: ['challengeCreate.io.errors.invalidObject'],
    };
  }
  const data = raw as Partial<ChallengeFileV1>;
  if (data.format !== 'tpi.challenge-create/v1') errors.push('challengeCreate.io.errors.format');
  const requiredText = (value: unknown, max: number, required = false): string => {
    if (typeof value !== 'string') {
      errors.push('challengeCreate.io.errors.text');
      return '';
    }
    if (required && !value.trim()) errors.push('challengeCreate.io.errors.required');
    if (value.length > max) errors.push('challengeCreate.io.errors.tooLong');
    return value;
  };
  const title = requiredText(data.title, 100, true);
  const description = normalizeDescription(
    requiredText(data.description, DESCRIPTION_HTML_MAX_LENGTH),
  );
  if (description.length > DESCRIPTION_HTML_MAX_LENGTH)
    errors.push('challengeCreate.io.errors.tooLong');
  const type = data.type;
  if (type !== 'PRACTICAL' && type !== 'THEORETICAL') errors.push('challengeCreate.io.errors.type');
  const difficulty = data.difficulty;
  if (difficulty !== 'BASIC' && difficulty !== 'MEDIUM' && difficulty !== 'ADVANCED')
    errors.push('challengeCreate.io.errors.difficulty');
  const settings = data.settings;
  if (!settings || typeof settings !== 'object') errors.push('challengeCreate.io.errors.settings');
  const s = settings ?? ({} as ChallengeFileV1['settings']);
  const practical = data.practical;
  if (type === 'PRACTICAL' && (!practical || typeof practical !== 'object'))
    errors.push('challengeCreate.io.errors.practicalFields');
  const language = practical?.language ?? null;
  const practicalType = practical?.practicalType ?? null;
  if (type === 'PRACTICAL') {
    if (!language) errors.push('challengeCreate.io.errors.practicalFields');
    if (!practicalType) errors.push('challengeCreate.io.errors.practicalFields');
    if (language && !catalogs.languages.includes(language)) {
      if (catalogs.retiredLanguages?.includes(language))
        warnings.push('challengeCreate.io.warnings.retiredLanguage');
      else warnings.push('challengeCreate.io.warnings.unknownLanguage');
    }
    if (practicalType && !catalogs.modalities.includes(practicalType)) {
      if (catalogs.retiredModalities?.includes(practicalType))
        warnings.push('challengeCreate.io.warnings.retiredModality');
      else warnings.push('challengeCreate.io.warnings.unknownModality');
    }
  }
  const integer = (value: unknown, min: number, max: number, nullable = false): number | null => {
    if (nullable && value === null) return null;
    if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
      errors.push('challengeCreate.io.errors.numberRange');
      return null;
    }
    return value;
  };
  const retries = integer(data.retries, 0, 98) ?? 0;
  const approvalThreshold = integer(data.approvalThreshold, 0, 100) ?? 0;
  const timeLimitMinutes = integer(s.timeLimitMinutes, 1, 10080, true);
  const coins = integer(s.coins, 0, 100000, true);
  const onTimeLimit = s.onTimeLimit;
  if (
    timeLimitMinutes === null
      ? onTimeLimit !== null
      : !['SUBMIT', 'CLOSE', 'MARK_LATE'].includes(String(onTimeLimit))
  )
    errors.push('challengeCreate.io.errors.timeAction');
  if (!['AUTOMATIC', 'MANUAL', 'MIXED'].includes(String(s.gradingMode)))
    errors.push('challengeCreate.io.errors.grading');
  if (!['HALF_UP', 'DOWN', 'NONE'].includes(String(s.scoreRounding)))
    errors.push('challengeCreate.io.errors.rounding');
  if (typeof s.itemsAllowed !== 'boolean') errors.push('challengeCreate.io.errors.items');
  for (const flag of [s.tutorEnabled, s.evaluatorEnabled])
    if (flag !== undefined && typeof flag !== 'boolean')
      errors.push('challengeCreate.io.errors.items');
  let xpMultiplier = typeof s.xpMultiplier === 'number' ? s.xpMultiplier : 0;
  if (s.xpPoints !== null && typeof s.xpPoints === 'number' && difficulty) {
    const base = catalogs.xpByDifficulty[difficultyXpKey[difficulty]];
    if (!base || s.xpPoints < 0) errors.push('challengeCreate.io.errors.xpConversion');
    else xpMultiplier = s.xpPoints / base;
  }
  if (
    !Number.isFinite(xpMultiplier) ||
    xpMultiplier < 0 ||
    xpMultiplier > 10 ||
    exceedsXpDecimals(xpMultiplier)
  )
    errors.push('challengeCreate.io.errors.xpMultiplier');
  const validDate = (value: unknown): string | null => {
    if (value === null) return null;
    if (typeof value !== 'string' || !isCalendarDate(value)) {
      errors.push('challengeCreate.io.errors.date');
      return null;
    }
    return value;
  };
  const validTime = (value: unknown): string | null => {
    if (value === null) return null;
    if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) {
      errors.push('challengeCreate.io.errors.time');
      return null;
    }
    return value;
  };
  const opensDate = validDate(data.opensDate);
  const opensTime = validTime(data.opensTime);
  const dueDate = validDate(data.dueDate);
  const dueTime = validTime(data.dueTime);
  if (errors.length || !type || !difficulty) return { ok: false, values: null, warnings, errors };
  return {
    ok: true,
    warnings,
    errors,
    values: {
      title,
      description,
      type,
      difficulty,
      retries,
      approvalThreshold,
      opensDate,
      opensTime,
      dueDate,
      dueTime,
      practicalType:
        type === 'PRACTICAL'
          ? practicalType && catalogs.modalities.includes(practicalType)
            ? practicalType
            : (catalogs.modalities[0] ?? null)
          : null,
      language:
        type === 'PRACTICAL'
          ? language && catalogs.languages.includes(language)
            ? language
            : (catalogs.languages[0] ?? null)
          : null,
      timeLimitMinutes,
      onTimeLimit,
      gradingMode: s.gradingMode,
      itemsAllowed: s.itemsAllowed,
      scoreRounding: s.scoreRounding,
      coins,
      xpMultiplier: Number(xpMultiplier.toFixed(2)),
      tutorEnabled: s.tutorEnabled === true,
      evaluatorEnabled: s.evaluatorEnabled === true,
    },
  };
}
