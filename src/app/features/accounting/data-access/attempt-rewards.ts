import type { BackendLivesMovement } from './accounting-http/backend-accounting.dto';

/**
 * Waits before reading again while the result is still being settled: Motor corrects and
 * Accounting settles a closure within seconds, so a few growing retries cover it without a button.
 * The first ones come soon: most closures are settled in a second or two.
 */
export const SETTLE_RETRY_MS: readonly number[] = [1000, 2000, 4000, 8000, 15000];

/**
 * The fields of `GET /engine-challenge/challenges/{challengeId}/intentos/{attemptId}` the rewards
 * need. Motor answers `coins` and `experience` once the correction is done, and null before.
 */
export interface MotorAttemptRewards {
  coins?: number | string | null;
  experience?: number | null;
}

/** What the attempt gave: Motor's award, the same amounts it sends Accounting to settle. */
export interface AttemptRewards {
  coins: number;
  experience: number;
}

/** Motor's award, or null while the correction is still pending. */
export function rewardsOf(result: MotorAttemptRewards | null | undefined): AttemptRewards | null {
  if (!result) return null;
  const coins =
    typeof result.coins === 'string' ? Number(result.coins) : (result.coins ?? Number.NaN);
  const experience = result.experience;
  if (!Number.isFinite(coins) || typeof experience !== 'number') return null;
  return { coins, experience };
}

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
