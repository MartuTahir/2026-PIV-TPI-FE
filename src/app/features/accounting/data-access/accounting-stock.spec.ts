import {
  canEquipItem,
  countEquipped,
  countSlots,
  getAvailableItems,
  getAvailableQuantity,
  groupAvailableItemsByType,
} from './accounting-stock';
import { CourseAccounting, AccountingItem } from './accounting.models';

describe('accounting stock', () => {
  const star: AccountingItem = {
    id: 'star',
    type: 'general',
    name: 'Estrella',
    icon: 'star',
    quantity: 2,
  };
  const book: AccountingItem = {
    id: 'book',
    type: 'theoretical',
    name: 'Libro',
    icon: 'pdf',
    quantity: 1,
  };
  const potion: AccountingItem = {
    id: 'potion',
    type: 'llm',
    name: 'Poción',
    icon: 'heart',
    quantity: 3,
  };

  const courseWith = (
    practical: (AccountingItem | null)[],
    theoretical: (AccountingItem | null)[],
  ): CourseAccounting => ({
    courseId: 'c1',
    courseName: 'Curso',
    level: 1,
    coins: 0,
    lives: 5,
    maxLives: 5,
    totalXp: 0,
    currentXp: 0,
    levelXp: 100,
    challengeTypes: ['practical', 'theoretical', 'llm'],
    backpack: { tone: 'red' },
    equippedItems: [
      { challengeType: 'practical', slots: practical },
      { challengeType: 'theoretical', slots: theoretical },
      { challengeType: 'llm', slots: [null, null, null] },
    ],
    unlockedItems: [star, book, potion],
  });

  it('shows every owned unit when nothing is equipped', () => {
    const course = courseWith([null, null, null], [null, null, null]);

    expect(getAvailableItems(course).map(i => [i.id, i.availableQuantity])).toEqual([
      ['star', 2],
      ['book', 1],
      ['potion', 3],
    ]);
  });

  it('counts equipped units across every challenge type', () => {
    const course = courseWith([star, null, null], [star, book, null]);

    expect(countEquipped(course, 'star')).toBe(2);
    expect(countEquipped(course, 'book')).toBe(1);
    expect(countEquipped(course, 'potion')).toBe(0);
  });

  it('counts the slots of a course and how many of them hold an item', () => {
    const course = courseWith([star, null, null], [star, book, null]);

    expect(countSlots(course)).toEqual({ total: 9, equipped: 3 });
    expect(countSlots(courseWith([null, null, null], [null, null, null]))).toEqual({
      total: 9,
      equipped: 0,
    });
  });

  it('derives available = owned - equipped and hides items at 0', () => {
    const oneStar = courseWith([star, null, null], [null, null, null]);
    expect(getAvailableQuantity(oneStar, 'star')).toBe(1);

    const bothStars = courseWith([star, null, null], [star, null, null]);
    expect(getAvailableQuantity(bothStars, 'star')).toBe(0);
    expect(getAvailableItems(bothStars).map(i => i.id)).toEqual(['book', 'potion']);
  });

  it('never mutates the owned quantity', () => {
    const course = courseWith([star, null, null], [star, null, null]);
    getAvailableItems(course);

    expect(star.quantity).toBe(2);
  });

  it('lets general items fit every challenge type', () => {
    expect(canEquipItem('general', 'practical')).toBe(true);
    expect(canEquipItem('general', 'theoretical')).toBe(true);
    expect(canEquipItem('general', 'llm')).toBe(true);
  });

  it('limits typed items to their own challenge type', () => {
    expect(canEquipItem('practical', 'practical')).toBe(true);
    expect(canEquipItem('practical', 'theoretical')).toBe(false);
    expect(canEquipItem('theoretical', 'llm')).toBe(false);
    expect(canEquipItem('llm', 'llm')).toBe(true);
    expect(canEquipItem('llm', 'practical')).toBe(false);
  });

  it('groups available items by type using available units only', () => {
    const course = courseWith([star, null, null], [star, null, null]);
    const groups = groupAvailableItemsByType(course);

    expect(groups.general).toEqual([]);
    expect(groups.practical).toEqual([]);
    expect(groups.theoretical.map(i => [i.id, i.availableQuantity])).toEqual([['book', 1]]);
    expect(groups.llm.map(i => [i.id, i.availableQuantity])).toEqual([['potion', 3]]);
  });
});
