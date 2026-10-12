import { BASE_DIFFICULTIES } from './parameter-value.validator';

/** A custom difficulty that grants less XP than the lowest base difficulty. */
export interface LowXpDifficulty {
  /** Key of the custom difficulty, as it will be saved. */
  readonly key: string;
  /** XP of the custom difficulty. */
  readonly xp: number;
  /** Key of the lowest base difficulty it is compared with. */
  readonly baseKey: string;
  /** XP of that base difficulty. */
  readonly baseXp: number;
}

/**
 * Finds the custom difficulties of PAR-01 / PAR-02 that grant less XP than the lowest base
 * difficulty. The backend accepts them, so this is a warning for the admin, not an error.
 *
 * A custom difficulty already saved with the same XP is not reported again, so an admin who
 * edits something else is not asked about it on every save.
 *
 * @param parameterKey Key of the parameter, e.g. `PAR-01`.
 * @param current Value saved today.
 * @param next Value about to be saved.
 * @returns The custom difficulties below the lowest base one, in the order they come.
 */
export function findDifficultiesBelowBase(
  parameterKey: string,
  current: unknown,
  next: unknown,
): LowXpDifficulty[] {
  const baseKeys = BASE_DIFFICULTIES.get(parameterKey);
  if (!baseKeys || !isRecord(next)) {
    return [];
  }
  const lowest = lowestBase(baseKeys, next);
  if (!lowest) {
    return [];
  }
  const saved = isRecord(current) ? current : {};
  const found: LowXpDifficulty[] = [];
  for (const [key, xp] of Object.entries(next)) {
    if (baseKeys.includes(key) || typeof xp !== 'number' || !Number.isFinite(xp)) {
      continue;
    }
    if (xp < lowest.xp && saved[key] !== xp) {
      found.push({ key, xp, baseKey: lowest.key, baseXp: lowest.xp });
    }
  }
  return found;
}

/**
 * Tells whether closing the edit panel would lose something the admin did: a changed value or
 * a reason already typed. Only the reason a user typed counts, not surrounding spaces.
 *
 * @param current Value saved today.
 * @param next Value in the form, with the options added or removed.
 * @param reason Reason typed so far.
 */
export function hasUnsavedChanges(current: unknown, next: unknown, reason: string): boolean {
  return reason.trim().length > 0 || !isSameValue(current, next);
}

function lowestBase(
  baseKeys: readonly string[],
  value: Record<string, unknown>,
): { key: string; xp: number } | null {
  let lowest: { key: string; xp: number } | null = null;
  for (const key of baseKeys) {
    const xp = value[key];
    if (typeof xp === 'number' && Number.isFinite(xp) && (!lowest || xp < lowest.xp)) {
      lowest = { key, xp };
    }
  }
  return lowest;
}

/**
 * Deep equality of JSON-like values; the order of the keys of an object does not matter, the
 * order of the items of an array does (a level curve can be saved as a list). The values come
 * from a JSON body or the edit form, so they never hold cycles or sparse arrays. Scalars are
 * compared with `Object.is`, so a `NaN` equals itself.
 */
function isSameValue(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, index) => isSameValue(item, b[index]));
  }
  if (isRecord(a) && isRecord(b)) {
    const keys = Object.keys(a);
    return (
      keys.length === Object.keys(b).length &&
      keys.every(key => key in b && isSameValue(a[key], b[key]))
    );
  }
  return Object.is(a, b);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
