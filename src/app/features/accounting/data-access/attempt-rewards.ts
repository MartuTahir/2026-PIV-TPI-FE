import type { BackendLivesMovement } from './accounting-http/backend-accounting.dto';

/**
 * Waits before reading again while the result is still being settled: Motor corrects and
 * Accounting settles a closure within seconds, so a few growing retries cover it without a button.
 * The first ones come soon: most closures are settled in a second or two.
 */
export const SETTLE_RETRY_MS: readonly number[] = [1000, 2000, 4000, 8000, 15000];

/**
 * Lives entries an attempt leaves, and the ones that correct them, all kept with the attempt. The
 * adjustments of a changed grade are read by name: the movements screen does not list them yet.
 */
const ATTEMPT_LIFE_ENTRIES: ReadonlySet<string> = new Set([
  'CHALLENGE_DEDUCT',
  'LIFE_REVERSAL',
  'CHALLENGE_LOSS_ADJUSTMENT_DEBIT',
  'CHALLENGE_LOSS_ADJUSTMENT_CREDIT',
]);

/**
 * Whether the attempt cost the student a life, after the professor's corrections: the deduction
 * and what corrects it (a reversal, or the adjustment of a changed grade) keep the attempt as
 * their source, so their sum says it. A shield or a non-final attempt leaves no deduction.
 */
export function lostALife(
  movements: readonly BackendLivesMovement[] | null | undefined,
  attemptId: string,
): boolean {
  const net = (movements ?? [])
    .filter(
      movement =>
        movement.sourceReferenceId === attemptId && ATTEMPT_LIFE_ENTRIES.has(movement.movementType),
    )
    .reduce((sum, movement) => sum + movement.quantity, 0);
  return net < 0;
}
