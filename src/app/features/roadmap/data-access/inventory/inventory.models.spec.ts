import { describe, expect, it } from 'vitest';

import {
  equipBlocker,
  EQUIP_BLOCKER_LABEL,
  INVENTORY_STATUS_LABEL,
  inventoryStatusLabel,
  isEquippable,
  isKnownInventoryStatus,
  KNOWN_INVENTORY_STATUSES,
} from './inventory.models';
import type { InventoryItemView } from './inventory.models';

function item(over: Partial<InventoryItemView> = {}): InventoryItemView {
  return {
    itemInstanceId: 'i-1',
    catalogItemId: 'ITEM-X',
    itemName: 'Item X',
    itemType: 'MISC',
    itemEffect: 'efecto',
    applicableChallengeScope: 'todos',
    status: 'AVAILABLE',
    maxCharges: 1,
    remainingUses: 1,
    ...over,
  };
}

describe('inventory.models', () => {
  describe('status typing', () => {
    it('recognises exactly the three known statuses', () => {
      expect([...KNOWN_INVENTORY_STATUSES]).toEqual(['AVAILABLE', 'EQUIPPED', 'CONSUMED']);
      for (const s of KNOWN_INVENTORY_STATUSES) {
        expect(isKnownInventoryStatus(s)).toBe(true);
      }
    });

    it('treats a backend status the FE does not know as unknown, not as an error', () => {
      // T-35.1 types `status` as a free String, so this is a real case.
      expect(isKnownInventoryStatus('LEGACY_UNKNOWN')).toBe(false);
      expect(isKnownInventoryStatus('')).toBe(false);
    });

    it('labels known statuses in Spanish and echoes unknown ones verbatim', () => {
      expect(inventoryStatusLabel('EQUIPPED')).toBe(INVENTORY_STATUS_LABEL.EQUIPPED);
      expect(inventoryStatusLabel('EQUIPPED')).toBe('equipado');
      expect(inventoryStatusLabel('CONSUMED')).toBe('consumido');
      expect(inventoryStatusLabel('LEGACY_UNKNOWN')).toBe('LEGACY_UNKNOWN');
    });
  });

  describe('equipBlocker', () => {
    it('allows an available item with uses left and a free life', () => {
      expect(equipBlocker(item(), 1)).toBeNull();
      expect(isEquippable(item(), 1)).toBe(true);
    });

    it('blocks an already equipped item', () => {
      expect(equipBlocker(item({ status: 'EQUIPPED' }), 1)).toBe('ALREADY_EQUIPPED');
    });

    it('blocks a consumed item and an item with no uses left', () => {
      expect(equipBlocker(item({ status: 'CONSUMED' }), 1)).toBe('NO_USES_LEFT');
      expect(equipBlocker(item({ remainingUses: 0 }), 1)).toBe('NO_USES_LEFT');
    });

    it('blocks when no life is free', () => {
      expect(equipBlocker(item(), 0)).toBe('NO_FREE_LIVES');
      expect(equipBlocker(item(), -1)).toBe('NO_FREE_LIVES');
    });

    it('checks already-equipped before lives, so the reason is the most specific one', () => {
      expect(equipBlocker(item({ status: 'EQUIPPED' }), 0)).toBe('ALREADY_EQUIPPED');
    });

    it('has a Spanish label for every rejection reason', () => {
      const reasons = [
        'NOT_OWNED',
        'NO_USES_LEFT',
        'NO_FREE_LIVES',
        'ALREADY_EQUIPPED',
        'NOTHING_EQUIPPED',
      ] as const;
      for (const r of reasons) {
        expect(EQUIP_BLOCKER_LABEL[r]).toBeTruthy();
      }
    });
  });
});
