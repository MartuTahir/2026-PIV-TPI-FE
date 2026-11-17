/** Minutes between two valid threshold durations, which is also the shortest valid duration. */
export const DURATION_STEP_MINUTES = 15;

/**
 * The duration the − (`-1`) or + (`1`) of the duration field leads to: the previous or the next
 * multiple of 15, never below 15, so a step always leaves a valid duration.
 *
 * A value typed off the step goes to the multiple on that side (7 and 9 go up to 15, 16 goes down
 * to 15), and an empty or unreadable value counts as 0, so both directions give 15 from there. The
 * duration has no maximum, so + is never capped.
 *
 * @param current duration in the field; null when the field is empty.
 * @param direction `1` for the next multiple, `-1` for the previous one.
 * @returns the stepped duration, a multiple of 15 that is at least 15.
 */
export function stepDurationMinutes(current: number | null, direction: 1 | -1): number {
  const step = DURATION_STEP_MINUTES;
  const value = current !== null && Number.isFinite(current) ? current : 0;
  const next =
    direction > 0 ? (Math.floor(value / step) + 1) * step : (Math.ceil(value / step) - 1) * step;
  return Math.max(step, next);
}
