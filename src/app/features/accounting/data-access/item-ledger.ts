import type { ItemArt } from './item-art';

/** One movement of items: units bought in the market or spent on a challenge. */
export interface ItemLedgerEntry {
  id: string;
  type: 'purchase' | 'use';
  itemName: string;
  art: ItemArt;
  /** Signed units: positive for a purchase, negative for a use. */
  quantity: number;
  occurredAt: Date;
}

// TODO(accounting): replace with the item ledger endpoint once the backend merges it; this
// preview only fixes the design.
export const ITEM_LEDGER_PREVIEW: readonly ItemLedgerEntry[] = [
  {
    id: 'preview-1',
    type: 'use',
    itemName: 'Escudo',
    art: { kind: 'shield', tier: 2 },
    quantity: -1,
    occurredAt: new Date('2026-10-28T18:40:00'),
  },
  {
    id: 'preview-2',
    type: 'purchase',
    itemName: 'Escudo',
    art: { kind: 'shield', tier: 2 },
    quantity: 2,
    occurredAt: new Date('2026-10-27T10:15:00'),
  },
  {
    id: 'preview-3',
    type: 'use',
    itemName: 'Potenciador de XP',
    art: { kind: 'xp-boost', tier: 1 },
    quantity: -1,
    occurredAt: new Date('2026-10-25T21:05:00'),
  },
  {
    id: 'preview-4',
    type: 'purchase',
    itemName: 'Potenciador de XP',
    art: { kind: 'xp-boost', tier: 1 },
    quantity: 1,
    occurredAt: new Date('2026-10-24T09:30:00'),
  },
  {
    id: 'preview-5',
    type: 'use',
    itemName: 'Congelador de racha',
    art: { kind: 'fire', tier: 1 },
    quantity: -1,
    occurredAt: new Date('2026-10-20T23:50:00'),
  },
  {
    id: 'preview-6',
    type: 'purchase',
    itemName: 'Cofre de botín',
    art: { kind: 'chest', tier: 1 },
    quantity: 1,
    occurredAt: new Date('2026-10-18T16:20:00'),
  },
  {
    id: 'preview-7',
    type: 'purchase',
    itemName: 'Congelador de racha',
    art: { kind: 'fire', tier: 1 },
    quantity: 1,
    occurredAt: new Date('2026-10-15T12:00:00'),
  },
];
