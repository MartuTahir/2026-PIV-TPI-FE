import type { BackendLivesMovement } from './accounting-http/backend-accounting.dto';

/**
 * Waits before reading again while the result is still being settled: Motor corrects and
 * Accounting settles a closure within seconds, so a few growing retries cover it without a button.
 * The first ones come soon: most closures are settled in a second or two.
 */
export const SETTLE_RETRY_MS: readonly number[] = [1000, 2000, 4000, 8000, 15000];

/**
 * Whether Accounting took a life for the attempt: the deduction keeps the attempt as its source.
 * A shield or a non-final attempt leaves no deduction.
 */
export function lostALife(
  movements: readonly BackendLivesMovement[] | null | undefined,
  attemptId: string,
): boolean {
  return (movements ?? []).some(
    movement =>
      movement.movementType === 'CHALLENGE_DEDUCT' && movement.sourceReferenceId === attemptId,
  );
}
