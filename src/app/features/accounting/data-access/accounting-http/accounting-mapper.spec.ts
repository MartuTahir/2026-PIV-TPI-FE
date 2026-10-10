import { CourseRef } from '../accounting.models';
import { backendItemsToAccountingItems, toCourseAccounting } from './accounting-mapper';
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

const COURSE: CourseRef = {
  courseId: 'c-1',
  courseName: 'Course',
  backpack: { tone: 'red' },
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

describe('toCourseAccounting', () => {
  it('takes balance, lives and max lives from the account state', () => {
    const course = toCourseAccounting(COURSE, ACCOUNT, [], 1250);

    expect(course.courseId).toBe('c-1');
    expect(course.courseName).toBe('Course');
    expect(course.backpack).toEqual({ tone: 'red' });
    expect(course.coins).toBe(120);
    expect(course.lives).toBe(2);
    expect(course.maxLives).toBe(4);
  });

  it('derives the level from the Roadmap XP', () => {
    const course = toCourseAccounting(COURSE, ACCOUNT, [], 1250);

    expect(course.totalXp).toBe(1250);
    expect(course.level).toBe(3);
    expect(course.xpUnavailable).toBeUndefined();
  });

  it('marks the XP as unavailable when Roadmap did not answer', () => {
    const course = toCourseAccounting(COURSE, ACCOUNT, [], null);

    expect(course.xpUnavailable).toBe(true);
  });

  it('maps the inventory and starts with every slot free', () => {
    const course = toCourseAccounting(COURSE, ACCOUNT, [instance('i-1', 'LOOT_CHEST', 'Cofre')], 0);

    expect(course.unlockedItems.map(i => i.id)).toEqual(['LOOT_CHEST:Cofre']);
    expect(course.challengeTypes).toEqual(['practical', 'theoretical', 'llm']);
    expect(course.equippedItems.map(g => g.slots)).toEqual([
      [null, null, null],
      [null, null, null],
      [null, null, null],
    ]);
  });
});
