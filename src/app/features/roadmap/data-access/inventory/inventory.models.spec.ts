import { describe, expect, it } from 'vitest';

import { KNOWN_INVENTORY_STATUSES } from './inventory.models';

describe('inventory.models', () => {
  it('lists exactly the four states of the Accounting ItemStatus machine', () => {
    expect([...KNOWN_INVENTORY_STATUSES]).toEqual([
      'AVAILABLE',
      'EQUIPPED',
      'RESERVED',
      'CONSUMED',
    ]);
  });
});
