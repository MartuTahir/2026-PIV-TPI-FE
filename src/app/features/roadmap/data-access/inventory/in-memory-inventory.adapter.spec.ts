import { firstValueFrom } from 'rxjs';
import { describe, expect, it } from 'vitest';

import { InMemoryInventoryAdapter } from './in-memory-inventory.adapter';
import type { InventoryView } from './inventory.models';
import { DEMO_INITIAL_LIVES, inventorySeed } from '../mocks/inventory.seed';

const COURSE = 'course-1';

function make(): InMemoryInventoryAdapter {
  return new InMemoryInventoryAdapter();
}

function read(adapter: InMemoryInventoryAdapter): Promise<InventoryView> {
  return firstValueFrom(adapter.getInventory(COURSE));
}

describe('InMemoryInventoryAdapter', () => {
  it('can seed a course above three lives without turning the fixture into a universal maximum', () => {
    const larger = inventorySeed('course-large', 'student', 5);
    expect(larger.currentLives).toBe(5);
    expect(larger.freeLives).toBe(4);
    const empty = inventorySeed('course-empty', 'student', 0);
    expect(empty.currentLives).toBe(0);
    expect(empty.reservedLives).toBe(0);
    expect(empty.freeLives).toBe(0);
  });

  it('returns the seeded inventory with 3 lives, 1 reserved and 2 free', async () => {
    const view = await read(make());
    expect(view.currentLives).toBe(DEMO_INITIAL_LIVES);
    expect(view.reservedLives).toBe(1);
    expect(view.freeLives).toBe(DEMO_INITIAL_LIVES - 1);
    expect(view.stale).toBe(false);
    expect(view.notice).toBeNull();
    expect(view.items.length).toBeGreaterThan(0);
  });

  it('hands out a copy, so mutating the result does not corrupt the adapter', async () => {
    const adapter = make();
    const first = await read(adapter);
    const target = first.items[0];
    if (target) {
      (target as { itemName: string }).itemName = 'mutado';
    }
    const second = await read(adapter);
    expect(second.items[0]?.itemName).not.toBe('mutado');
  });

  it('never changes the data between reads: the view is read-only', async () => {
    const adapter = make();
    const before = await read(adapter);
    const after = await read(adapter);
    expect(after.items.map(i => i.status)).toEqual(before.items.map(i => i.status));
    expect(after.freeLives).toBe(before.freeLives);
    expect(after.reservedLives).toBe(before.reservedLives);
  });

  it('degrade() flags the view as stale with the given notice', async () => {
    const adapter = make();
    await firstValueFrom(adapter.degrade('Accounting no respondió'));
    const view = await read(adapter);
    expect(view.stale).toBe(true);
    expect(view.notice).toBe('Accounting no respondió');
    // The last known data is still there, not blanked out.
    expect(view.items.length).toBeGreaterThan(0);
  });

  it('degradeError() fails with a DegradationError', async () => {
    const adapter = make();
    await expect(firstValueFrom(adapter.degradeError('boom'))).rejects.toThrow('boom');
  });
});
