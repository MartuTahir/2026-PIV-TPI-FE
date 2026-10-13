import { describe, expect, it } from 'vitest';

import {
  INVENTORY_STATUS_LABEL,
  inventoryStatusLabel,
  isKnownInventoryStatus,
  KNOWN_INVENTORY_STATUSES,
} from './inventory.models';

describe('inventory.models', () => {
  describe('status typing', () => {
    it('recognises exactly the four states of the Accounting ItemStatus machine', () => {
      expect([...KNOWN_INVENTORY_STATUSES]).toEqual([
        'AVAILABLE',
        'EQUIPPED',
        'RESERVED',
        'CONSUMED',
      ]);
      for (const s of KNOWN_INVENTORY_STATUSES) {
        expect(isKnownInventoryStatus(s)).toBe(true);
      }
    });

    it('treats a backend status the FE does not know as unknown, not as an error', () => {
      // Accounting types `status` as a free String, so this is a real case.
      expect(isKnownInventoryStatus('LEGACY_UNKNOWN')).toBe(false);
      expect(isKnownInventoryStatus('')).toBe(false);
    });

    it.each([
      ['AVAILABLE', 'inventoryRm.status.AVAILABLE'],
      ['EQUIPPED', 'inventoryRm.status.EQUIPPED'],
      ['RESERVED', 'inventoryRm.status.RESERVED'],
      ['CONSUMED', 'inventoryRm.status.CONSUMED'],
    ])('labels %s as "%s"', (status, label) => {
      expect(inventoryStatusLabel(status)).toBe(label);
    });

    it('echoes unknown statuses verbatim', () => {
      expect(inventoryStatusLabel('LEGACY_UNKNOWN')).toBe('LEGACY_UNKNOWN');
    });

    it('covers every known status in the label map', () => {
      expect(Object.keys(INVENTORY_STATUS_LABEL).sort()).toEqual(
        [...KNOWN_INVENTORY_STATUSES].sort(),
      );
    });
  });
});
