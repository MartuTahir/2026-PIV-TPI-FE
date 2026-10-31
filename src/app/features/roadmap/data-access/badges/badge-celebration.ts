/** Prefix of the key where a student's already-seen badges of a course are remembered. */
const SEEN_PREFIX = 'tpi.badges.seen.';

/**
 * Key under which the badges a student has already seen are kept, one per student and course.
 * @param courseCohortId course-cohort
 * @param studentId student
 * @returns the storage key
 */
export function seenKey(courseCohortId: string, studentId: string): string {
  return `${SEEN_PREFIX}${courseCohortId}.${studentId}`;
}

/**
 * The badges already seen, or null the first time (nothing was stored yet) or when the storage
 * cannot be read. Never throws: a blocked storage must not break the page.
 * @param storage browser storage, if there is one
 * @param key storage key
 * @returns the ids already seen, or null
 */
export function readSeen(
  storage: Pick<Storage, 'getItem'> | undefined,
  key: string,
): Set<string> | null {
  try {
    const raw = storage?.getItem(key);
    if (!raw) return null;
    const ids: unknown = JSON.parse(raw);
    return Array.isArray(ids)
      ? new Set(ids.filter((id): id is string => typeof id === 'string'))
      : null;
  } catch {
    return null;
  }
}

/**
 * Remembers the badges seen so far.
 * @param storage browser storage, if there is one
 * @param key storage key
 * @param ids every badge id seen so far
 * @returns false when it could not be written (blocked or full storage)
 */
export function writeSeen(
  storage: Pick<Storage, 'setItem'> | undefined,
  key: string,
  ids: Iterable<string>,
): boolean {
  try {
    if (!storage) return false;
    storage.setItem(key, JSON.stringify([...ids]));
    return true;
  } catch {
    return false;
  }
}

/**
 * The badges earned that the student was not told about yet. The first time there is nothing to
 * compare with, so none is new: the ones earned long ago must not all be celebrated at once.
 * @param earned the badges the student has earned
 * @param seen the ids already seen, or null the first time
 * @returns the new ones, in the order they came
 */
export function newlyEarned<T extends { badgeId: string }>(
  earned: T[],
  seen: Set<string> | null,
): T[] {
  return seen ? earned.filter(b => !seen.has(b.badgeId)) : [];
}
