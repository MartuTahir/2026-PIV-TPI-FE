import { ChallengeXpSemantics, isXpInRange } from '../types/challenge-settings';
import { baseXpFor, xpRangeFor } from './challenge-authoring.util';
import { DESCRIPTION_HTML_MAX_LENGTH, normalizeDescription } from './challenge-html.util';

/** Values held by the challenge creation form and transferred by import/export. */
export interface ChallengeCreateFormValues {
  title: string;
  description: string;
  type: 'PRACTICAL' | 'THEORETICAL';
  difficulty: 'BASIC' | 'MEDIUM' | 'ADVANCED';
  retries: number;
  approvalThreshold: number;
  practicalType: string | null;
  language: string | null;
  frontendKind: string | null;
  timeLimitMinutes: number | null;
  onTimeLimit: 'SUBMIT' | 'CLOSE' | 'MARK_LATE' | null;
  gradingMode: 'AUTOMATIC' | 'MANUAL' | 'MIXED';
  itemsAllowed: boolean;
  scoreRounding: 'HALF_UP' | 'DOWN' | 'NONE';
  coins: number | null;
  /** Experience points; null keeps the base of the difficulty. */
  xp: number | null;
  /** How the engine awards the imported XP value. */
  xpSemantics: ChallengeXpSemantics;
  tutorEnabled: boolean;
  evaluatorEnabled: boolean;
}

export interface ChallengeImportCatalogs {
  modalities: readonly string[];
  languages: readonly string[];
  frontendKindsByLanguage?: Readonly<Record<string, readonly string[]>>;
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
  practical: { language: string; practicalType: string; frontendKind: string } | null;
  settings: {
    timeLimitMinutes: number | null;
    onTimeLimit: 'SUBMIT' | 'CLOSE' | 'MARK_LATE' | null;
    gradingMode: 'AUTOMATIC' | 'MANUAL' | 'MIXED';
    itemsAllowed: boolean;
    scoreRounding: 'HALF_UP' | 'DOWN' | 'NONE';
    coins: number | null;
    xpPoints: number | null;
    /** Missing in exports made before XP semantics were included. */
    xpSemantics?: ChallengeXpSemantics;
    /** Written by older exports instead of `xpPoints`: a multiple of the difficulty base. */
    xpMultiplier?: number;
    tutorEnabled?: boolean;
    evaluatorEnabled?: boolean;
  };
}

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
    practical:
      formValue.type === 'PRACTICAL' && formValue.language && formValue.practicalType
        ? {
            language: formValue.language,
            practicalType: formValue.practicalType,
            frontendKind: formValue.frontendKind ?? 'none',
          }
        : null,
    settings: {
      timeLimitMinutes: formValue.timeLimitMinutes,
      onTimeLimit: formValue.onTimeLimit,
      gradingMode: formValue.gradingMode,
      itemsAllowed: formValue.itemsAllowed,
      scoreRounding: formValue.scoreRounding,
      coins: formValue.coins,
      xpPoints: formValue.xp,
      xpSemantics: formValue.xpSemantics,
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

/** Validates an imported v1 document atomically; keys it does not know (such as the old opening and due dates) are ignored; errors always return null values. */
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
  const frontendKind = practical?.frontendKind ?? 'none';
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
    const availableFrontendKinds = catalogs.frontendKindsByLanguage?.[language ?? ''] ?? ['none'];
    if (typeof frontendKind !== 'string' || !availableFrontendKinds.includes(frontendKind))
      warnings.push('challengeCreate.io.warnings.unknownFrontend');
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
  let xp: number | null = null;
  let xpSemantics: ChallengeXpSemantics =
    s.xpSemantics ?? (typeof s.xpPoints === 'number' ? 'MAX_PROPORTIONAL' : 'FLAT');
  if (
    s.xpSemantics !== undefined &&
    s.xpSemantics !== 'FLAT' &&
    s.xpSemantics !== 'MAX_PROPORTIONAL'
  )
    errors.push('challengeCreate.io.errors.xpPoints');
  const isLegacyXp =
    (s.xpPoints === null || s.xpPoints === undefined) && s.xpMultiplier !== undefined;
  if (typeof s.xpPoints === 'number') {
    xp = s.xpPoints;
  } else if (s.xpPoints !== null && s.xpPoints !== undefined) {
    errors.push('challengeCreate.io.errors.xpPoints');
  } else if (isLegacyXp) {
    // Old exports represented XP as a fixed reward, so retain that engine behavior.
    xpSemantics = 'FLAT';
    const multiplier = s.xpMultiplier;
    const base = difficulty ? baseXpFor(catalogs.xpByDifficulty, difficulty) : null;
    const hasValidPrecision =
      typeof multiplier === 'number' &&
      Math.abs(multiplier * 100 - Math.round(multiplier * 100)) <= 1e-9;
    if (
      typeof multiplier !== 'number' ||
      !Number.isFinite(multiplier) ||
      multiplier < 0 ||
      multiplier > 10 ||
      !hasValidPrecision ||
      base === null ||
      !difficulty
    ) {
      errors.push('challengeCreate.io.errors.xpConversion');
    } else if (multiplier !== 1) {
      const convertedXp = Math.round(multiplier * base);
      const range = xpRangeFor(catalogs.xpByDifficulty, difficulty);
      if (range === null) errors.push('challengeCreate.io.errors.xpConversion');
      else if (!isXpInRange(convertedXp, range)) {
        xp = Math.min(range.max, Math.max(range.min, convertedXp));
        warnings.push(
          multiplier === 0
            ? 'challengeCreate.io.warnings.xpZeroAdjusted'
            : 'challengeCreate.io.warnings.xpAdjusted',
        );
      } else xp = convertedXp;
    }
  }
  if (
    !isLegacyXp &&
    xp !== null &&
    difficulty &&
    !isXpInRange(xp, xpRangeFor(catalogs.xpByDifficulty, difficulty))
  )
    errors.push('challengeCreate.io.errors.xpPoints');
  if (errors.length || !type || !difficulty) return { ok: false, values: null, warnings, errors };
  const availableFrontendKinds = catalogs.frontendKindsByLanguage?.[language ?? ''] ?? ['none'];
  const validatedFrontendKind =
    type === 'PRACTICAL' &&
    typeof frontendKind === 'string' &&
    availableFrontendKinds.includes(frontendKind)
      ? frontendKind
      : 'none';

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
      frontendKind: validatedFrontendKind,
      timeLimitMinutes,
      onTimeLimit,
      gradingMode: s.gradingMode,
      itemsAllowed: s.itemsAllowed,
      scoreRounding: s.scoreRounding,
      coins,
      xp,
      xpSemantics,
      tutorEnabled: s.tutorEnabled === true,
      evaluatorEnabled: s.evaluatorEnabled === true,
    },
  };
}
