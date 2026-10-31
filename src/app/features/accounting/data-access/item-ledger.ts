import type { BackendItemMovement } from './accounting-http/backend-accounting.dto';
import { itemArt } from './item-art';
import type { ItemArt } from './item-art';

/** What a movement counts: whole items (bought, revoked) or the charges of one item. */
export type ItemLedgerUnit = 'unit' | 'use';

/** One row of the item ledger. The `id` only tells the rows apart for the view. */
export interface ItemLedgerEntry {
  id: string;
  /** i18n key of what happened: "Compra", "Uso en desafío"... */
  kindKey: string;
  /** True for a purchase, the one movement drawn in the colour of the coins it cost. */
  purchase: boolean;
  itemName: string;
  art: ItemArt;
  /** Signed change in `unit`s; null for a type the front does not know yet. */
  amount: number | null;
  unit: ItemLedgerUnit;
  /** Charges the item had left after the movement. */
  usesLeft: number;
  /** Charges the item was bought with. */
  maxUses: number;
  occurredAt: Date;
}

interface ItemMovementMeaning {
  kindKey: string;
  amount: number;
  unit: ItemLedgerUnit;
}

/**
 * Meaning of each type the endpoint lists. Exhaustive over the known types, so a type added to
 * the DTO does not compile until it has one. Each row is one item, or one charge of it.
 */
export const ITEM_MOVEMENT_MEANINGS: Readonly<
  Record<BackendItemMovement['movementType'], ItemMovementMeaning>
> = {
  ACQUIRED: { kindKey: 'accounting.itemLedger.kinds.ACQUIRED', amount: 1, unit: 'unit' },
  REVOKED: { kindKey: 'accounting.itemLedger.kinds.REVOKED', amount: -1, unit: 'unit' },
  RESOLVED: { kindKey: 'accounting.itemLedger.kinds.RESOLVED', amount: -1, unit: 'use' },
  CHARGE_RESTORED: {
    kindKey: 'accounting.itemLedger.kinds.CHARGE_RESTORED',
    amount: 1,
    unit: 'use',
  },
  RECTIFICATION_SPENT: {
    kindKey: 'accounting.itemLedger.kinds.RECTIFICATION_SPENT',
    amount: -1,
    unit: 'use',
  },
  RECTIFICATION_RESTORED: {
    kindKey: 'accounting.itemLedger.kinds.RECTIFICATION_RESTORED',
    amount: 1,
    unit: 'use',
  },
};

/** Name of a movement whose type the front does not know yet: Accounting can send a new one. */
export const UNKNOWN_ITEM_MOVEMENT_KEY = 'accounting.itemLedger.kinds.other';

/** Rows of the ledger, in the order the backend sends them (newest first). */
export function toItemLedgerEntries(movements: readonly BackendItemMovement[]): ItemLedgerEntry[] {
  return movements.map(movement => {
    const meaning = Object.hasOwn(ITEM_MOVEMENT_MEANINGS, movement.movementType)
      ? ITEM_MOVEMENT_MEANINGS[movement.movementType]
      : null;
    return {
      id: movement.id,
      kindKey: meaning?.kindKey ?? UNKNOWN_ITEM_MOVEMENT_KEY,
      purchase: movement.movementType === 'ACQUIRED',
      itemName: movement.itemName,
      art: itemArt(movement.itemType, movement.maxCharges),
      amount: meaning?.amount ?? null,
      unit: meaning?.unit ?? 'unit',
      usesLeft: movement.remainingUsesAfter,
      maxUses: movement.maxCharges,
      occurredAt: new Date(movement.createdDatetime),
    };
  });
}
