import { TestBed } from '@angular/core/testing';

import { BankService } from './bank.service';
import { getAvailableQuantity } from './inventory-stock';
import { CourseInventory, InventoryChallengeType } from './inventory.models';

describe('BankService', () => {
  let service: BankService;
  const ANGULAR = 'course-angular-advanced';

  const course = (id: string): CourseInventory => {
    const found = service.userInventory.value()?.courses.find(c => c.courseId === id);
    if (!found) throw new Error(`Course ${id} not found`);
    return found;
  };
  const slotIds = (courseId: string, type: InventoryChallengeType): (string | null)[] =>
    course(courseId)
      .equippedItems.find(g => g.challengeType === type)
      ?.slots.map(slot => slot?.id ?? null) ?? [];
  const available = (itemId: string): number => getAvailableQuantity(course(ANGULAR), itemId);

  beforeEach(async () => {
    service = TestBed.inject(BankService);
    TestBed.tick();
    await new Promise(resolve => setTimeout(resolve));
  });

  it('consumes available stock when equipping, without touching the owned quantity', () => {
    // Estrella de bonus: owned 2, already equipped once in Prácticos.
    expect(available('ang-2')).toBe(1);

    const equipped = service.equipItem({
      courseId: ANGULAR,
      challengeType: 'theoretical',
      slotIndex: 1,
      itemId: 'ang-2',
    });

    expect(equipped).toBe(true);
    expect(slotIds(ANGULAR, 'theoretical')).toEqual(['ang-3', 'ang-2', null]);
    expect(available('ang-2')).toBe(0);
    expect(course(ANGULAR).unlockedItems.find(i => i.id === 'ang-2')?.quantity).toBe(2);
  });

  it('rejects equipping an item without available units and keeps the state', () => {
    service.equipItem({
      courseId: ANGULAR,
      challengeType: 'theoretical',
      slotIndex: 1,
      itemId: 'ang-2',
    });
    const before = service.userInventory.value();

    const equipped = service.equipItem({
      courseId: ANGULAR,
      challengeType: 'llm',
      slotIndex: 2,
      itemId: 'ang-2',
    });

    expect(equipped).toBe(false);
    expect(service.userInventory.value()).toBe(before);
  });

  it('rejects an occupied slot, a duplicate in the row or an item not owned', () => {
    const before = service.userInventory.value();
    const base = { courseId: ANGULAR, challengeType: 'practical' as const };

    expect(service.equipItem({ ...base, slotIndex: 0, itemId: 'ang-7' })).toBe(false);
    expect(service.equipItem({ ...base, slotIndex: 2, itemId: 'ang-2' })).toBe(false);
    expect(service.equipItem({ ...base, slotIndex: 2, itemId: 'node-1' })).toBe(false);
    expect(service.userInventory.value()).toBe(before);
  });

  it('returns the unit to the available stock when unequipping', () => {
    service.equipItem({
      courseId: ANGULAR,
      challengeType: 'theoretical',
      slotIndex: 1,
      itemId: 'ang-2',
    });
    expect(available('ang-2')).toBe(0);

    service.unequipItem({ courseId: ANGULAR, challengeType: 'theoretical', slotIndex: 1 });
    expect(available('ang-2')).toBe(1);

    service.unequipItem({ courseId: ANGULAR, challengeType: 'practical', slotIndex: 1 });
    expect(available('ang-2')).toBe(2);
    expect(slotIds(ANGULAR, 'practical')).toEqual(['ang-1', null, null]);
  });

  it('ignores unequip on an empty slot', () => {
    expect(
      service.unequipItem({ courseId: 'course-node-api', challengeType: 'llm', slotIndex: 0 }),
    ).toBe(false);
  });
});
