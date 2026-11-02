import type {
  BackendItemMovement,
  BackendLivesMovement,
} from '../../../accounting/data-access/accounting-http/backend-accounting.dto';
import { lostALife } from '../../../accounting/data-access/attempt-rewards';
import type { MotorAttemptResult } from '../../practical-review/data-access/attempt-feedback.models';

/** Accounting `itemType` of the item that protects a life. */
export const SHIELD_ITEM_TYPE = 'SHIELD';

/** Motor `item_effect` of an item that absorbs a failed attempt, so no life is lost. */
export const ABSORB_FAILURE_EFFECT = 'ABSORB_FAILURE';

/**
 * How the challenge ended, from Motor's `verdict`. `null` means there is no verdict to tell (the
 * correction is pending, or Motor did not answer): no badge is drawn.
 */
export type AttemptVerdict = 'passed' | 'failed';

/**
 * Maps Motor's `verdict` to what the screen tells. Motor's `status = FAILED` is not read here on
 * purpose: it means the attempt was closed WITHOUT a verdict (expired, cancelled, abandoned).
 * @param verdict Motor `verdict`: `PASSED`, `FAILED`, `PENDING` or null
 * @returns the verdict, or null when there is none to show
 */
export function verdictOf(verdict: string | null | undefined): AttemptVerdict | null {
  if (verdict === 'PASSED') return 'passed';
  if (verdict === 'FAILED') return 'failed';
  return null;
}

/** What happened to the student's lives in the attempt. */
export type LifeOutcome =
  /** A failed attempt that cost a life. */
  | 'lost'
  /** A failed attempt where a shield absorbed the life. */
  | 'shielded'
  /** A passed attempt: the lives stay as they were. */
  | 'unchanged'
  /**
   * There is not enough information to say: no verdict, or a failed attempt with no trace of the
   * life in the ledgers (Accounting may still be writing it, or there was no life at stake).
   */
  | 'unknown';

/** What an item did in the attempt. */
export type UsedItemOutcome = 'charge' | 'consumed';

/** An item the attempt used: one that lost a charge, or that was consumed. */
export interface UsedItem {
  /** The instance of the item (not the offer it came from). */
  instanceId: string;
  /** Accounting `itemType`, e.g. `SHIELD`. */
  type: string;
  name: string;
  maxCharges: number;
  /** Charges left after the attempt. */
  remainingUses: number;
  /** `charge` when the item still has charges, `consumed` when none are left. */
  outcome: UsedItemOutcome;
}

/**
 * The items an attempt used, from the item ledger. A used item is a `RESOLVED` movement of the
 * attempt (Accounting calls the attempt `challenge_id`). Items that were reserved but not applied
 * are released and never appear in this ledger, so they are not listed. An instance used twice
 * keeps its newest entry, which holds the charges it has left.
 * @param movements the newest item movements, newest first
 * @param attemptId the attempt the movements must belong to
 * @returns the items that applied
 */
export function usedItemsOf(
  movements: readonly BackendItemMovement[],
  attemptId: string,
): UsedItem[] {
  const seen = new Set<string>();
  const used: UsedItem[] = [];
  for (const movement of movements) {
    if (movement.movementType !== 'RESOLVED' || movement.challengeId !== attemptId) continue;
    if (seen.has(movement.itemInstanceId)) continue;
    seen.add(movement.itemInstanceId);
    used.push({
      instanceId: movement.itemInstanceId,
      type: movement.itemType,
      name: movement.itemName,
      maxCharges: movement.maxCharges,
      remainingUses: movement.remainingUsesAfter,
      outcome: movement.remainingUsesAfter > 0 ? 'charge' : 'consumed',
    });
  }
  return used;
}

/** What Motor says about the items of a closed attempt. */
export interface MotorItems {
  /** The item instances the attempt consumed. */
  consumedIds: readonly string[];
  /** Whether a consumed item absorbs a failure: the shield saved the life. */
  absorbedFailure: boolean;
}

/**
 * Reads the items of an attempt from Motor's `reserved_items` and `consumed_item_ids`, which are
 * authoritative: the recap is built from them, never inferred from the score.
 * @param motor Motor's answer for the attempt
 * @returns the consumed items, or null when this Motor does not report them yet
 */
export function motorItemsOf(
  motor: Pick<MotorAttemptResult, 'reservedItems' | 'consumedItemIds'>,
): MotorItems | null {
  if (!Array.isArray(motor.consumedItemIds)) return null;
  const consumed = new Set(motor.consumedItemIds);
  return {
    consumedIds: [...consumed],
    absorbedFailure: (motor.reservedItems ?? []).some(
      item => consumed.has(item.itemInstanceId) && item.itemEffect === ABSORB_FAILURE_EFFECT,
    ),
  };
}

/**
 * The items the recap lists. With Motor's answer they are the consumed ones, and the item ledger
 * only adds their name and the charges they kept; without it, the ledger's own reading stays.
 * @param ledgerUsed the items the item ledger shows for the attempt
 * @param motorItems what Motor says, or null when it does not report items
 * @returns the items, or null while a consumed item is not in the item ledger yet
 */
export function recapItems(
  ledgerUsed: readonly UsedItem[],
  motorItems: MotorItems | null,
): UsedItem[] | null {
  if (!motorItems) return [...ledgerUsed];
  const byInstance = new Map(ledgerUsed.map(item => [item.instanceId, item]));
  const items = motorItems.consumedIds.map(id => byInstance.get(id));
  return items.every((item): item is UsedItem => item !== undefined) ? items : null;
}

/**
 * Infers what happened to the lives of an attempt.
 *
 * This is an INFERENCE, not a field: Motor decides whether a failed attempt costs a life, and
 * Accounting does not expose that decision. What the front can see is the trace each outcome
 * leaves:
 *
 * - a `CHALLENGE_DEDUCT` entry in the lives ledger (net of its reversals) means a life was lost;
 * - otherwise, on a failed attempt, a consumed item that absorbs the failure (Motor's
 *   `ABSORB_FAILURE`, or a `SHIELD` resolved in the item ledger when Motor does not report
 *   items) means the shield protected the life;
 * - a failed attempt with neither trace stays `unknown`: Accounting may still be writing the
 *   deduction, or there was no life at stake, and the ledgers cannot tell those apart;
 * - a passed attempt leaves the lives unchanged.
 *
 * The life resolution of the attempt, requested to Accounting in
 * https://github.com/2026-P4-BE/tpi-accounting/issues/427, would replace this guess and say
 * "no life at stake" for certain.
 * @param verdict  the verdict Motor gave, or null
 * @param lives    the newest lives movements
 * @param shielded whether a consumed item absorbed the failure
 * @param attemptId the attempt
 * @returns the life outcome
 */
export function inferLifeOutcome(
  verdict: AttemptVerdict | null,
  lives: readonly BackendLivesMovement[],
  shielded: boolean,
  attemptId: string,
): LifeOutcome {
  if (lostALife(lives, attemptId)) return 'lost';
  if (verdict === 'passed') return 'unchanged';
  if (verdict === 'failed' && shielded) return 'shielded';
  return 'unknown';
}

/** A duration split for display. */
export interface DurationParts {
  hours: number;
  minutes: number;
  seconds: number;
}

/**
 * Splits a duration in seconds into hours, minutes and seconds.
 * @param totalSeconds Motor `resolution_duration_seconds`
 * @returns the parts, or null when the duration is missing or negative
 */
export function durationParts(totalSeconds: number | null | undefined): DurationParts | null {
  if (typeof totalSeconds !== 'number' || !Number.isFinite(totalSeconds) || totalSeconds < 0) {
    return null;
  }
  const whole = Math.round(totalSeconds);
  return {
    hours: Math.floor(whole / 3600),
    minutes: Math.floor((whole % 3600) / 60),
    seconds: whole % 60,
  };
}
