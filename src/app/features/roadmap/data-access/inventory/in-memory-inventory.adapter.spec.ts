import { firstValueFrom } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';

import { InMemoryInventoryAdapter } from './in-memory-inventory.adapter';
import { INVENTORY_SEED_IDS, MAX_LIVES } from '../mocks/inventory.seed';

const COURSE = 'course-1';

function make(): InMemoryInventoryAdapter {
  return new InMemoryInventoryAdapter();
}

async function read(adapter: InMemoryInventoryAdapter) {
  return firstValueFrom(adapter.getInventory(COURSE));
}

describe('InMemoryInventoryAdapter', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns the seeded inventory with 3 lives, 1 reserved and 2 free', async () => {
    const view = await read(make());
    expect(view.currentLives).toBe(MAX_LIVES);
    expect(view.reservedLives).toBe(1);
    expect(view.freeLives).toBe(MAX_LIVES - 1);
    expect(view.stale).toBe(false);
    expect(view.notice).toBeNull();
    expect(view.items.length).toBeGreaterThan(0);
  });

  it('echoes the requested courseId, as the real endpoint does', async () => {
    const view = await read(make());
    expect(view.courseId).toBe(COURSE);
  });

  it('hands out a copy, so mutating the result does not corrupt the adapter', async () => {
    const adapter = make();
    const first = await read(adapter);
    (first.items[0] as { itemName: string }).itemName = 'mutado';
    const second = await read(adapter);
    expect(second.items[0].itemName).not.toBe('mutado');
  });

  it('persists the equipped item across instances via localStorage', async () => {
    const adapter = make();
    await firstValueFrom(adapter.equip(COURSE, INVENTORY_SEED_IDS.extraLife));
    const afterNewInstance = await read(make());
    const equipped = afterNewInstance.items.find(
      i => i.itemInstanceId === INVENTORY_SEED_IDS.extraLife,
    );
    expect(equipped?.status).toBe('EQUIPPED');
  });

  describe('equip', () => {
    it('reserves a life and moves the item to EQUIPPED', async () => {
      const adapter = make();
      const before = await read(adapter);
      const result = await firstValueFrom(adapter.equip(COURSE, INVENTORY_SEED_IDS.extraLife));

      expect(result.ok).toBe(true);
      expect(result.reason).toBeNull();
      expect(result.freeLives).toBe(before.freeLives - 1);

      const after = await read(adapter);
      expect(after.currentLives).toBe(before.currentLives);
      expect(after.reservedLives).toBe(before.reservedLives + 1);
      expect(after.items.find(i => i.itemInstanceId === INVENTORY_SEED_IDS.extraLife)?.status).toBe(
        'EQUIPPED',
      );
    });

    it('keeps previously equipped items equipped: several items fit at once', async () => {
      const adapter = make();
      // The seed already ships `hint` as EQUIPPED with 1 life reserved.
      await firstValueFrom(adapter.equip(COURSE, INVENTORY_SEED_IDS.extraLife));
      const view = await read(adapter);
      const equipped = view.items.filter(i => i.status === 'EQUIPPED');
      expect(equipped.map(i => i.itemInstanceId).sort()).toEqual(
        [INVENTORY_SEED_IDS.extraLife, INVENTORY_SEED_IDS.hint].sort(),
      );
      expect(view.reservedLives).toBe(2);
    });

    it('rejects an item the student does not own (T-35.5 "Ítem ajeno rechazado")', async () => {
      const adapter = make();
      await expect(firstValueFrom(adapter.equip(COURSE, 'no-existe'))).rejects.toMatchObject({
        reason: 'NOT_OWNED',
      });
    });

    it('rejects an item that is already equipped', async () => {
      const adapter = make();
      const result = await firstValueFrom(adapter.equip(COURSE, INVENTORY_SEED_IDS.hint));
      expect(result.ok).toBe(false);
      expect(result.reason).toBe('ALREADY_EQUIPPED');
    });

    it('rejects an item with no uses left', async () => {
      const adapter = make();
      const result = await firstValueFrom(adapter.equip(COURSE, INVENTORY_SEED_IDS.shield));
      expect(result.ok).toBe(false);
      expect(result.reason).toBe('NO_USES_LEFT');
    });

    it('rejects once the three lives are all reserved', async () => {
      const adapter = make();
      // 3 lives, 1 already reserved by `hint`: two more can be equipped.
      await firstValueFrom(adapter.equip(COURSE, INVENTORY_SEED_IDS.extraLife));
      await firstValueFrom(adapter.equip(COURSE, INVENTORY_SEED_IDS.skipNode));

      const drained = await read(adapter);
      expect(drained.freeLives).toBe(0);
      expect(drained.reservedLives).toBe(MAX_LIVES);

      // `legacy` is AVAILABLE with a use left, so the only blocker is the lives.
      const result = await firstValueFrom(adapter.equip(COURSE, INVENTORY_SEED_IDS.legacy));
      expect(result.ok).toBe(false);
      expect(result.reason).toBe('NO_FREE_LIVES');
    });

    it('keeps freeLives consistent with currentLives - reservedLives', async () => {
      const adapter = make();
      await firstValueFrom(adapter.equip(COURSE, INVENTORY_SEED_IDS.extraLife));
      const view = await read(adapter);
      expect(view.freeLives).toBe(view.currentLives - view.reservedLives);
    });

    it('never drives reservedLives below zero', async () => {
      const adapter = make();
      await firstValueFrom(adapter.unequip(COURSE, INVENTORY_SEED_IDS.hint));
      await firstValueFrom(adapter.unequip(COURSE, INVENTORY_SEED_IDS.hint));
      const view = await read(adapter);
      expect(view.reservedLives).toBe(0);
    });
  });

  describe('unequip', () => {
    it('releases the reserved life and returns the item to AVAILABLE', async () => {
      const adapter = make();
      const before = await read(adapter);
      const result = await firstValueFrom(adapter.unequip(COURSE, INVENTORY_SEED_IDS.hint));

      expect(result.ok).toBe(true);
      const after = await read(adapter);
      expect(after.freeLives).toBe(before.freeLives + 1);
      expect(after.reservedLives).toBe(before.reservedLives - 1);
      expect(after.items.find(i => i.itemInstanceId === INVENTORY_SEED_IDS.hint)?.status).toBe(
        'AVAILABLE',
      );
    });

    it('rejects when nothing is equipped', async () => {
      const adapter = make();
      const result = await firstValueFrom(adapter.unequip(COURSE, INVENTORY_SEED_IDS.extraLife));
      expect(result.ok).toBe(false);
      expect(result.reason).toBe('NOTHING_EQUIPPED');
    });

    it('rejects an unknown id', async () => {
      const adapter = make();
      await expect(firstValueFrom(adapter.unequip(COURSE, 'no-existe'))).rejects.toMatchObject({
        reason: 'NOT_OWNED',
      });
    });
  });

  describe('degrade', () => {
    it('flags the view as stale with the given notice (T-35.5 "Degradación con aviso")', async () => {
      const adapter = make();
      adapter.degrade('Accounting no respondió');
      const view = await read(adapter);
      expect(view.stale).toBe(true);
      expect(view.notice).toBe('Accounting no respondió');
      // The last known data is still there, not blanked out.
      expect(view.items.length).toBeGreaterThan(0);
    });
  });
});
