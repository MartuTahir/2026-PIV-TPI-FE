import { countEquipped, getAvailableItems, getAvailableQuantity } from './inventory-stock';
import { CourseInventory, InventoryItem } from './inventory.models';

describe('inventory stock', () => {
  const star: InventoryItem = { id: 'star', name: 'Estrella', icon: 'star', quantity: 2 };
  const book: InventoryItem = { id: 'book', name: 'Libro', icon: 'pdf', quantity: 1 };
  const potion: InventoryItem = { id: 'potion', name: 'Poción', icon: 'heart', quantity: 3 };

  const courseWith = (
    practical: (InventoryItem | null)[],
    theoretical: (InventoryItem | null)[],
  ): CourseInventory => ({
    courseId: 'c1',
    courseName: 'Curso',
    level: 1,
    coins: 0,
    lives: 5,
    maxLives: 5,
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
});
