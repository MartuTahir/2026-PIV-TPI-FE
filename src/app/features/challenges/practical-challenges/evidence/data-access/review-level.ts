import type { CourseIntegrityRow } from './evidence-integrity';

/** How much attention an attempt asks for when the professor decides what to open first. */
export type ReviewLevel = 'normal' | 'grave' | 'critical';

/** From this similarity (0 to 1) with another submission of the course an attempt is worth a look. */
export const SIMILARITY_GRAVE = 0.6;

/** From this similarity an attempt is the first to open. */
export const SIMILARITY_CRITICAL = 0.85;

/** From this many signals to review an attempt is the first to open. */
export const SIGNALS_CRITICAL = 3;

/** The levels from the least to the most urgent; the position is the rank used to sort. */
export const REVIEW_LEVELS: readonly ReviewLevel[] = ['normal', 'grave', 'critical'];

/**
 * The attention an attempt asks for, from its signals to review and its highest similarity. It orders the
 * attempts to open first and nothing else: it is not a verdict, it has no score and it never touches the
 * grade. A signal and a similar submission together ask for more than either alone.
 */
export function reviewLevel(
  row: Pick<CourseIntegrityRow, 'priorityCount' | 'maxSimilarity'>,
): ReviewLevel {
  const signals = row.priorityCount;
  const similarity = row.maxSimilarity ?? 0;
  if (
    signals >= SIGNALS_CRITICAL ||
    similarity >= SIMILARITY_CRITICAL ||
    (signals >= 1 && similarity >= SIMILARITY_GRAVE)
  ) {
    return 'critical';
  }
  return signals >= 1 || similarity >= SIMILARITY_GRAVE ? 'grave' : 'normal';
}

/** The position of a level, 0 for normal, to sort by urgency. */
export function reviewRank(level: ReviewLevel): number {
  return REVIEW_LEVELS.indexOf(level);
}

/** Most urgent first; ties by signals, then by similarity, then by student for a stable order. */
export function compareByAttention(
  left: CourseIntegrityRow,
  right: CourseIntegrityRow,
  nameOf: (row: CourseIntegrityRow) => string,
): number {
  return (
    reviewRank(reviewLevel(right)) - reviewRank(reviewLevel(left)) ||
    right.priorityCount - left.priorityCount ||
    (right.maxSimilarity ?? -1) - (left.maxSimilarity ?? -1) ||
    nameOf(left).localeCompare(nameOf(right))
  );
}
