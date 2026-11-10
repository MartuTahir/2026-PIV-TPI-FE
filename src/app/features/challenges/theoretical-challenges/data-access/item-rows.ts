import { ITEM_RECAP_KINDS } from '../../data-access/node-feedback.service';
import { ABSORB_FAILURE_EFFECT, ConsumedItem } from './attempt-summary';

/** One consumed item, with the keys of the name and of the sentence that says what it did. */
export interface ItemRow {
  item: ConsumedItem;
  /** The name to translate when the inventory gives none: the one of its effect. */
  nameKey: string;
  hintKey: string;
}

/**
 * The consumed items of an attempt as the result shows them, the same in the classic summary and
 * on the arcade's closing sign so both say the same thing.
 * @param consumed the items the attempt consumed
 * @param shielded whether a shield saved the life, which changes the sentence of that shield
 * @returns one row per item
 */
export function itemRowsOf(consumed: readonly ConsumedItem[], shielded: boolean): ItemRow[] {
  return consumed.map(item => ({
    item,
    nameKey: Object.hasOwn(ITEM_RECAP_KINDS, item.effect)
      ? `challengeItemRecap.itemNames.${item.effect}`
      : 'challengeItemRecap.itemUsed',
    hintKey:
      shielded && item.effect === ABSORB_FAILURE_EFFECT
        ? 'attemptResult.reward.lives.shielded'
        : item.remainingUses === 0
          ? 'attemptResult.reward.items.consumed'
          : item.remainingUses !== null && item.maxCharges !== null
            ? 'attemptResult.reward.items.charge'
            : 'attemptResult.reward.items.used',
  }));
}
