/** Last level the student saw on the home, per course. */
export type SeenLevels = Readonly<Record<string, number>>;

/**
 * Reads the saved levels.
 *
 * @param raw stored text
 * @returns the levels; empty when there is nothing readable, so a first visit celebrates nothing
 */
export function parseSeenLevels(raw: string | null): SeenLevels {
  try {
    const value: unknown = JSON.parse(raw ?? '{}');
    return value && typeof value === 'object' ? (value as SeenLevels) : {};
  } catch {
    return {};
  }
}

/**
 * Course whose level went up since the last visit. A course never seen before does not count: a
 * first visit has nothing to compare with.
 *
 * @param seen levels of the last visit
 * @param courses current level of each course
 * @returns the course with the highest new level, or `null`
 */
export function risenCourse<T extends { id: string; level: number }>(
  seen: SeenLevels,
  courses: readonly T[],
): T | null {
  const risen = courses
    .filter(course => seen[course.id] !== undefined && course.level > seen[course.id])
    .sort((a, b) => b.level - a.level);
  return risen[0] ?? null;
}
