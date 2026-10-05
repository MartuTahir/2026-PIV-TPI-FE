import { describe, expect, it } from 'vitest';

import {
  INVENTORY_STATUS_LABEL,
  inventoryStatusLabel,
  isKnownInventoryStatus,
  KNOWN_INVENTORY_STATUSES,
} from './inventory.models';

describe('inventory.models', () => {
  describe('status typing', () => {
    it('recognises exactly the known statuses', () => {
      expect([...KNOWN_INVENTORY_STATUSES]).toEqual(['AVAILABLE', 'CONSUMED']);
      for (const s of KNOWN_INVENTORY_STATUSES) {
        expect(isKnownInventoryStatus(s)).toBe(true);
      }
    });

    it('treats a backend status the FE does not know as unknown, not as an error', () => {
      // Accounting types `status` as a free String, so this is a real case.
      expect(isKnownInventoryStatus('LEGACY_UNKNOWN')).toBe(false);
      expect(isKnownInventoryStatus('')).toBe(false);
    });

    it('labels known statuses in Spanish and echoes unknown ones verbatim', () => {
      expect(inventoryStatusLabel('AVAILABLE')).toBe(INVENTORY_STATUS_LABEL.AVAILABLE);
      expect(inventoryStatusLabel('AVAILABLE')).toBe('disponible');
      expect(inventoryStatusLabel('CONSUMED')).toBe('consumido');
      expect(inventoryStatusLabel('LEGACY_UNKNOWN')).toBe('LEGACY_UNKNOWN');
    });
  });
});
