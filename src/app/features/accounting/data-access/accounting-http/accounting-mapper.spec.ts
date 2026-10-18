import { CourseRef } from '../accounting.models';
import {
  backendItemsToAccountingItems,
  itemsByStatus,
  toCourseAccounting,
  toEquipSummary,
  toPendingPurchases,
} from './accounting-mapper';
import { BackendAccountState, BackendInventoryItem } from './backend-accounting.dto';

const instance = (
  id: string,
  overrides: Partial<BackendInventoryItem> = {},
): BackendInventoryItem => ({
  itemInstanceId: id,
  catalogItemId: 'cat-shield',
  itemName: 'Escudo',
  itemType: 'SHIELD',
  itemEffect: 'ABSORB_FAILURE',
  applicableChallengeScope: 'ALL',
  status: 'AVAILABLE',
  createdDatetime: '2026-09-26T00:00:00Z',
  maxCharges: 2,
  remainingUses: 2,
  ...overrides,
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
  it('groups units of the same catalog item, with their scope, effect and charges', () => {
    const items = backendItemsToAccountingItems([instance('i-1'), instance('i-2')]);

    expect(items).toEqual([
      {
        id: 'cat-shield:2',
        name: 'Escudo',
        art: { kind: 'shield', tier: 2 },
        kind: 'SHIELD',
        effect: 'ABSORB_FAILURE',
        scope: 'ALL',
        quantity: 2,
        maxCharges: 2,
        remainingUses: 2,
        instanceIds: ['i-1', 'i-2'],
      },
    ]);
  });

  it('keeps apart units of the same item with different charges left', () => {
    const items = backendItemsToAccountingItems([
      instance('i-1'),
      instance('i-2', { remainingUses: 1 }),
    ]);

    expect(items.map(i => [i.remainingUses, i.quantity])).toEqual([
      [2, 1],
      [1, 1],
    ]);
  });

  it('reads a null scope as any challenge, as Accounting does', () => {
    const [item] = backendItemsToAccountingItems([
      instance('i-1', { applicableChallengeScope: null }),
    ]);

    expect(item.scope).toBe('ALL');
  });

  it('keeps an item with a scope this screen does not know as another scope', () => {
    const [item] = backendItemsToAccountingItems([
      instance('i-1', {
        applicableChallengeScope: 'EXAMS_ONLY' as BackendInventoryItem['applicableChallengeScope'],
      }),
    ]);

    expect(item.scope).toBe('OTHER');
  });

  it('groups by type and name when the catalog id is missing, with a default sprite', () => {
    const items = backendItemsToAccountingItems([
      instance('i-1', { catalogItemId: undefined, itemType: 'MYSTERY', itemName: 'Misterio' }),
    ]);

    expect(items.map(i => [i.id, i.art.kind])).toEqual([['MYSTERY:Misterio:2', 'chest']]);
  });
});

describe('itemsByStatus', () => {
  it('splits the inventory by state and leaves consumed units out', () => {
    const split = itemsByStatus([
      instance('a'),
      instance('e', { status: 'EQUIPPED' }),
      instance('r', { status: 'RESERVED' }),
      instance('c', { status: 'CONSUMED', remainingUses: 0 }),
    ]);

    expect(split.available.flatMap(i => i.instanceIds)).toEqual(['a']);
    expect(split.equipped.flatMap(i => i.instanceIds)).toEqual(['e']);
    expect(split.reserved.flatMap(i => i.instanceIds)).toEqual(['r']);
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
    expect(toCourseAccounting(COURSE, ACCOUNT, [], null).xpUnavailable).toBe(true);
  });

  it('places each item by its state', () => {
    const course = toCourseAccounting(
      COURSE,
      ACCOUNT,
      [instance('a'), instance('e', { status: 'EQUIPPED' }), instance('r', { status: 'RESERVED' })],
      0,
    );

    expect(course.unlockedItems.map(i => i.instanceIds)).toEqual([['a']]);
    expect(course.equippedItems.map(i => i.instanceIds)).toEqual([['e']]);
    expect(course.reservedItems.map(i => i.instanceIds)).toEqual([['r']]);
  });
});

describe('toEquipSummary', () => {
  it('keeps the lives and only the equipped and reserved items', () => {
    const { createdDatetime: _, ...base } = instance('x');
    const summary = toEquipSummary({
      currentLives: 3,
      reservedLives: 1,
      items: [
        { ...base, itemInstanceId: 'e', status: 'EQUIPPED' },
        { ...base, itemInstanceId: 'r', status: 'RESERVED' },
        { ...base, itemInstanceId: 'a', status: 'AVAILABLE' },
      ],
    });

    expect(summary.currentLives).toBe(3);
    expect(summary.reservedLives).toBe(1);
    expect(summary.equipped.flatMap(i => i.instanceIds)).toEqual(['e']);
    expect(summary.reserved.flatMap(i => i.instanceIds)).toEqual(['r']);
  });
});

describe('toPendingPurchases', () => {
  it('maps every PENDING hold, soonest expiration first', () => {
    const purchases = toPendingPurchases({
      activeHolds: [
        {
          holdId: 'late',
          orderId: 'o-2',
          orderType: 'AUCTION_BID',
          amount: 300,
          expiresAt: '2026-10-13T10:00:00Z',
        },
        {
          holdId: 'soon',
          orderId: 'o-1',
          orderType: 'DIRECT_PURCHASE',
          amount: 1200,
          expiresAt: '2026-10-12T15:30:00Z',
        },
      ],
    });

    expect(purchases.map(p => [p.holdId, p.kind, p.amount])).toEqual([
      ['soon', 'DIRECT_PURCHASE', 1200],
      ['late', 'AUCTION_BID', 300],
    ]);
    expect(purchases[0].expiresAt.toISOString()).toBe('2026-10-12T15:30:00.000Z');
  });
});
