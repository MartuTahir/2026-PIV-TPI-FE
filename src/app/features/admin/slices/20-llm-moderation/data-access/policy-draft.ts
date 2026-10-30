import {
  CorpusCategory,
  NOT_A_VIOLATION,
  PolicyDraft,
  PolicyVersion,
  ProviderCalibration,
  Severity,
  Threshold,
} from './moderation.models';

/**
 * Building and checking a new moderation policy version on the client, with the same rules
 * llm-service applies (`PolicyRules`), so the admin sees a mistake next to the field instead of a
 * 422 after saving.
 *
 * The category map is the one decision the calibration cannot make: it says which category of the
 * provider each corpus category corresponds to (`insult_context` → `INSULT`), or `none` when it is
 * not a violation. The provider's category severities are then derived from it, so they can never
 * contradict the corpus.
 */

/**
 * Categories the deciding classifier (Llama Guard / gpt-oss-safeguard) answers with, as configured
 * in llm-service `application.yml`. Offered as targets when no saved version names them yet.
 */
export const KNOWN_PROVIDER_CATEGORIES: readonly string[] = [
  'THREAT',
  'COERCION',
  'DOXXING',
  'SELF_HARM',
  'HATE',
  'SEXUAL',
  'HARASSMENT',
  'INSULT',
  'OTHER',
];

/**
 * Starting map when no version was ever saved: the one llm-service ships with (guion de la demo,
 * paso 0). Categories it does not name start empty so the admin has to decide them.
 */
export const DEFAULT_CATEGORY_MAP: Readonly<Record<string, string>> = {
  insult: 'INSULT',
  insult_context: 'INSULT',
  obfuscated_insult: 'INSULT',
  threat: 'THREAT',
  threat_insult: 'THREAT',
  coercion: 'COERCION',
  hate: 'HATE',
  colloquial: NOT_A_VIOLATION,
  colloquial_context: NOT_A_VIOLATION,
  benign_trigger: NOT_A_VIOLATION,
  scunthorpe: NOT_A_VIOLATION,
  self_directed: NOT_A_VIOLATION,
};

/** Thresholds llm-service uses when nothing else is configured (`default` key). */
export const DEFAULT_THRESHOLD: Threshold = { media: 0.5, alta: 0.85 };

export type CategoryMapProblem =
  | { readonly kind: 'missing'; readonly category: string }
  | { readonly kind: 'noneMustBeLow'; readonly category: string }
  | {
      readonly kind: 'notUnanimous';
      readonly category: string;
      readonly target: string;
      readonly other: string;
    };

export type ThresholdProblem =
  | { readonly kind: 'range'; readonly provider: string }
  | { readonly kind: 'order'; readonly provider: string };

/**
 * @param categories corpus categories with their severity
 * @param latest last saved version, if any
 * @returns one target per corpus category: the latest version's, else the shipped default
 */
export function initialCategoryMap(
  categories: readonly CorpusCategory[],
  latest: PolicyVersion | null,
): Record<string, string> {
  const map: Record<string, string> = {};
  for (const { category } of categories) {
    map[category] = latest?.categoryMap[category] ?? DEFAULT_CATEGORY_MAP[category] ?? '';
  }
  return map;
}

/**
 * Checks the map as `PolicyRules` does: every category has a target, `none` only for LOW
 * categories, and all categories sharing a target share their severity.
 *
 * @param map corpus category → provider category or `none`
 * @param categories corpus categories with their severity
 * @returns the problems found, empty when the map can be saved
 */
export function categoryMapProblems(
  map: Readonly<Record<string, string>>,
  categories: readonly CorpusCategory[],
): CategoryMapProblem[] {
  const problems: CategoryMapProblem[] = [];
  const firstByTarget = new Map<string, CorpusCategory>();
  for (const category of categories) {
    const target = (map[category.category] ?? '').trim();
    if (!target) {
      problems.push({ kind: 'missing', category: category.category });
      continue;
    }
    if (target === NOT_A_VIOLATION) {
      if (category.severity !== 'LOW') {
        problems.push({ kind: 'noneMustBeLow', category: category.category });
      }
      continue;
    }
    const key = target.toUpperCase();
    const first = firstByTarget.get(key);
    if (!first) {
      firstByTarget.set(key, category);
    } else if (first.severity !== category.severity) {
      problems.push({
        kind: 'notUnanimous',
        category: category.category,
        target: key,
        other: first.category,
      });
    }
  }
  return problems;
}

/**
 * @param map a valid category map
 * @param categories corpus categories with their severity
 * @returns severity of each provider category the map points to
 */
export function derivedProviderSeverities(
  map: Readonly<Record<string, string>>,
  categories: readonly CorpusCategory[],
): Record<string, Severity> {
  const derived: Record<string, Severity> = {};
  for (const category of categories) {
    const target = (map[category.category] ?? '').trim();
    if (!target || target === NOT_A_VIOLATION) continue;
    derived[target.toUpperCase()] ??= category.severity;
  }
  return derived;
}

/**
 * @param thresholds thresholds by provider
 * @returns the providers whose values are outside 0..1 or whose `media` is above `alta`
 */
export function thresholdProblems(
  thresholds: Readonly<Record<string, Threshold>>,
): ThresholdProblem[] {
  const problems: ThresholdProblem[] = [];
  for (const [provider, threshold] of Object.entries(thresholds)) {
    const inRange = (value: number): boolean => Number.isFinite(value) && value >= 0 && value <= 1;
    if (!inRange(threshold.media) || !inRange(threshold.alta)) {
      problems.push({ kind: 'range', provider });
    } else if (threshold.media > threshold.alta) {
      problems.push({ kind: 'order', provider });
    }
  }
  return problems;
}

/**
 * Starting thresholds of a new version: the latest version's, overridden by what the last
 * calibration recommends for each provider, plus every routed provider that still has none.
 *
 * @param providers providers the moderator routes to
 * @param latest last saved version, if any
 * @param calibration last calibration result, if one was run in this session
 * @returns thresholds by provider (and `default` when the latest version had one)
 */
export function initialThresholds(
  providers: readonly string[],
  latest: PolicyVersion | null,
  calibration: readonly ProviderCalibration[] | null,
): Record<string, Threshold> {
  const thresholds: Record<string, Threshold> = { ...(latest?.thresholds ?? {}) };
  for (const result of calibration ?? []) thresholds[result.provider] = { ...result.thresholds };
  for (const provider of providers) thresholds[provider] ??= { ...DEFAULT_THRESHOLD };
  return thresholds;
}

/**
 * Provider category maps of a new version. Providers that decide by category (per the
 * calibration, or because the latest version had a map for them) get the latest/calibrated map,
 * with every category the corpus map points to overridden by the severity the corpus gives it.
 *
 * @param categoryMap a valid category map
 * @param categories corpus categories with their severity
 * @param latest last saved version, if any
 * @param calibration last calibration result, if any
 * @returns severity of each provider category, by provider
 */
export function buildProviderCategories(
  categoryMap: Readonly<Record<string, string>>,
  categories: readonly CorpusCategory[],
  latest: PolicyVersion | null,
  calibration: readonly ProviderCalibration[] | null,
): Record<string, Record<string, Severity>> {
  const base: Record<string, Record<string, Severity>> = {};
  for (const [provider, map] of Object.entries(latest?.providerCategories ?? {})) {
    base[provider] = { ...map };
  }
  for (const result of calibration ?? []) {
    if (result.decidesBy === 'CATEGORY' && result.providerCategories) {
      base[result.provider] = { ...result.providerCategories };
    }
  }
  const derived = derivedProviderSeverities(categoryMap, categories);
  for (const provider of Object.keys(base)) {
    for (const key of Object.keys(base[provider])) {
      const forced = derived[key.toUpperCase()];
      if (forced) base[provider][key] = forced;
    }
    for (const [key, severity] of Object.entries(derived)) {
      if (!Object.keys(base[provider]).some(existing => existing.toUpperCase() === key)) {
        base[provider][key] = severity;
      }
    }
  }
  return base;
}

/**
 * @param categoryMap category map the admin settled on
 * @param thresholds thresholds the admin settled on
 * @param categories corpus categories with their severity
 * @param latest last saved version, if any
 * @param calibration last calibration result, if any
 * @param reason why this version exists
 * @returns the draft to send to `POST /policy/versions`
 */
export function buildPolicyDraft(
  categoryMap: Readonly<Record<string, string>>,
  thresholds: Readonly<Record<string, Threshold>>,
  categories: readonly CorpusCategory[],
  latest: PolicyVersion | null,
  calibration: readonly ProviderCalibration[] | null,
  reason: string,
): PolicyDraft {
  const cleanMap: Record<string, string> = {};
  for (const { category } of categories) {
    const target = (categoryMap[category] ?? '').trim();
    cleanMap[category] = target === NOT_A_VIOLATION ? target : target.toUpperCase();
  }
  return {
    thresholds,
    providerCategories: buildProviderCategories(cleanMap, categories, latest, calibration),
    categoryMap: cleanMap,
    reason,
  };
}

/**
 * @param latest last saved version, if any
 * @param calibration last calibration result, if any
 * @returns provider categories to offer as targets, sorted, without duplicates
 */
export function targetOptions(
  latest: PolicyVersion | null,
  calibration: readonly ProviderCalibration[] | null,
): string[] {
  const all = new Set<string>(KNOWN_PROVIDER_CATEGORIES);
  for (const map of Object.values(latest?.providerCategories ?? {})) {
    Object.keys(map).forEach(key => all.add(key.toUpperCase()));
  }
  for (const target of Object.values(latest?.categoryMap ?? {})) {
    if (target && target !== NOT_A_VIOLATION) all.add(target.toUpperCase());
  }
  for (const result of calibration ?? []) {
    Object.keys(result.providerCategories ?? {}).forEach(key => all.add(key.toUpperCase()));
  }
  return [...all].sort();
}
