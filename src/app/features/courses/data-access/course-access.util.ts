/**
 * Storage key used to track the latest access timestamps for courses (cohorts)
 * in client-side storage (per user session/browser).
 */
export const COURSE_LAST_ACCESS_KEY = 'tpi-courses-last-access';

/**
 * Returns a record mapping cohortId to access timestamp (in ms).
 */
export function getCourseAccessTimestamps(): Record<string, number> {
  try {
    if (typeof localStorage === 'undefined') {
      return {};
    }
    const raw = localStorage.getItem(COURSE_LAST_ACCESS_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, number>) : {};
  } catch {
    return {};
  }
}

/**
 * The item whose cohort was accessed last, or `undefined` when none of them has an access.
 * @param items candidates, usually the user's courses
 * @param idOf cohort id of an item
 * @param timestamps access times by cohort id; defaults to the stored ones
 */
export function lastAccessed<T>(
  items: readonly T[],
  idOf: (item: T) => string,
  timestamps: Record<string, number> = getCourseAccessTimestamps(),
): T | undefined {
  let best: T | undefined;
  let bestTime = 0;
  for (const item of items) {
    const time = timestamps[idOf(item)] ?? 0;
    if (time > bestTime) {
      best = item;
      bestTime = time;
    }
  }
  return best;
}

/**
 * Records an access to a course cohort by storing the current timestamp.
 */
export function recordCourseAccess(cohortId: string): void {
  try {
    if (typeof localStorage === 'undefined' || !cohortId) {
      return;
    }
    const current = getCourseAccessTimestamps();
    current[cohortId] = Date.now();
    localStorage.setItem(COURSE_LAST_ACCESS_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage quota or access errors gracefully.
  }
}

/** Id of the cohort accessed last, or `undefined` when none was. */
export function lastAccessedCourseId(
  timestamps: Record<string, number> = getCourseAccessTimestamps(),
): string | undefined {
  return lastAccessed(Object.keys(timestamps), id => id, timestamps);
}
