import { CourseAccounting } from '../accounting.models';
import { applyAccountingData, backendItemsToAccountingItems } from './accounting-mapper';
import { BackendAccountState, BackendInventoryItem } from './backend-accounting.dto';

const instance = (
  id: string,
  itemType: string,
  itemName: string,
  status: BackendInventoryItem['status'] = 'AVAILABLE',
): BackendInventoryItem => ({
  itemInstanceId: id,
  itemName,
  itemType,
  status,
  createdDatetime: '2026-09-26T00:00:00Z',
});

const ACCOUNT: BackendAccountState = {
  availableBalance: 120,
  totalBalance: 150,
  reservedBalance: 30,
  currentLives: 2,
  maxLives: 4,
  reservedLives: 1,
  totalLivesLost: 3,
  isActive: true,
};

const COURSE: CourseAccounting = {
  courseId: 'c-1',
  courseName: 'Course',
  level: 1,
  coins: 999,
  lives: 5,
  maxLives: 5,
  totalXp: 0,
  currentXp: 0,
  levelXp: 100,
  challengeTypes: ['practical'],
  backpack: { tone: 'red' },
  equippedItems: [
    {
      challengeType: 'practical',
      slots: [{ id: 'mock', name: 'Mock', icon: 'star', type: 'general', quantity: 1 }, null, null],
    },
  ],
  unlockedItems: [{ id: 'mock', name: 'Mock', icon: 'star', type: 'general', quantity: 1 }],
};

describe('backendItemsToAccountingItems', () => {
  it('groups instances by type and name, counting owned units', () => {
    const items = backendItemsToAccountingItems([
      instance('i-1', 'SHIELD', 'Escudo'),
      instance('i-2', 'SHIELD', 'Escudo', 'EQUIPPED'),
      instance('i-3', 'LIFE', 'Poción'),
    ]);

    expect(items).toEqual([
      {
        id: 'SHIELD:Escudo',
        name: 'Escudo',
        icon: 'lock',
        kind: 'SHIELD',
        type: 'general',
        quantity: 2,
        instanceIds: ['i-1', 'i-2'],
      },
      {
        id: 'LIFE:Poción',
        name: 'Poción',
        icon: 'heart',
        kind: 'LIFE',
        type: 'general',
        quantity: 1,
        instanceIds: ['i-3'],
      },
    ]);
  });

  it('drops consumed instances and falls back to a default icon for unknown types', () => {
    const items = backendItemsToAccountingItems([
      instance('i-1', 'SHIELD', 'Escudo', 'CONSUMED'),
      instance('i-2', 'MYSTERY', 'Misterio'),
    ]);

    expect(items.map(i => [i.id, i.icon])).toEqual([['MYSTERY:Misterio', 'scroll']]);
  });
});

describe('applyAccountingData', () => {
  it('keeps the course untouched when nothing was available', () => {
    expect(applyAccountingData(COURSE, null, null)).toBe(COURSE);
  });

  it('overlays balance, lives and max lives from the account state', () => {
    const course = applyAccountingData(COURSE, ACCOUNT, null);

    expect(course.coins).toBe(120);
    expect(course.lives).toBe(2);
    expect(course.maxLives).toBe(4);
    expect(course.unlockedItems).toBe(COURSE.unlockedItems);
  });

  it('replaces the inventory and frees every slot when items are available', () => {
    const course = applyAccountingData(COURSE, null, [instance('i-1', 'LOOT_CHEST', 'Cofre')]);

    expect(course.coins).toBe(999);
    expect(course.unlockedItems.map(i => i.id)).toEqual(['LOOT_CHEST:Cofre']);
    expect(course.equippedItems[0].slots).toEqual([null, null, null]);
  });
});
