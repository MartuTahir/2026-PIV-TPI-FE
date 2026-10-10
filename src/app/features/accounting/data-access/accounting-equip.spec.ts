import { equipInCourse, unequipInCourse } from './accounting-equip';
import { COURSES_FIXTURE } from './accounting.fixtures';
import { AccountingChallengeType, CourseAccounting, EquipItemRequest } from './accounting.models';
import { getAvailableQuantity } from './accounting-stock';

describe('equipInCourse and unequipInCourse', () => {
  const [ANGULAR] = COURSES_FIXTURE;
  const COURSE_ID = ANGULAR.courseId;

  const slotIds = (course: CourseAccounting, type: AccountingChallengeType): (string | null)[] =>
    course.equippedItems.find(g => g.challengeType === type)?.slots.map(s => s?.id ?? null) ?? [];
  const equip = (
    course: CourseAccounting,
    request: Omit<EquipItemRequest, 'courseId'>,
  ): CourseAccounting | undefined => equipInCourse(course, { courseId: COURSE_ID, ...request });

  it('consumes available stock when equipping, without touching the owned quantity', () => {
    // Estrella de bonus: owned 2, already equipped once in Prácticos.
    expect(getAvailableQuantity(ANGULAR, 'ang-2')).toBe(1);

    const course = equip(ANGULAR, { challengeType: 'theoretical', slotIndex: 1, itemId: 'ang-2' });

    expect(course).toBeDefined();
    expect(slotIds(course!, 'theoretical')).toEqual(['ang-3', 'ang-2', null]);
    expect(getAvailableQuantity(course!, 'ang-2')).toBe(0);
    expect(course!.unlockedItems.find(i => i.id === 'ang-2')?.quantity).toBe(2);
  });

  it('rejects equipping an item without available units', () => {
    const course = equip(ANGULAR, { challengeType: 'theoretical', slotIndex: 1, itemId: 'ang-2' })!;

    expect(equip(course, { challengeType: 'llm', slotIndex: 2, itemId: 'ang-2' })).toBeUndefined();
  });

  it('rejects an occupied slot, a duplicate in the row or an item not owned', () => {
    const base = { challengeType: 'practical' as const };

    expect(equip(ANGULAR, { ...base, slotIndex: 0, itemId: 'ang-7' })).toBeUndefined();
    expect(equip(ANGULAR, { ...base, slotIndex: 2, itemId: 'ang-2' })).toBeUndefined();
    expect(equip(ANGULAR, { ...base, slotIndex: 2, itemId: 'node-1' })).toBeUndefined();
  });

  it('rejects an item whose type does not match the challenge type', () => {
    // Libro de Signals is theoretical: it cannot go to Prácticos or LLM.
    expect(
      equip(ANGULAR, { challengeType: 'practical', slotIndex: 2, itemId: 'ang-6' }),
    ).toBeUndefined();
    expect(equip(ANGULAR, { challengeType: 'llm', slotIndex: 2, itemId: 'ang-6' })).toBeUndefined();
    expect(
      equip(ANGULAR, { challengeType: 'theoretical', slotIndex: 1, itemId: 'ang-6' }),
    ).toBeDefined();
  });

  it('equips a general item in any challenge type', () => {
    // Cofre sorpresa is general.
    const course = equip(ANGULAR, { challengeType: 'llm', slotIndex: 2, itemId: 'ang-7' });

    expect(slotIds(course!, 'llm')).toEqual(['ang-4', 'ang-5', 'ang-7']);
  });

  it('rejects a request for another course or a slot that does not exist', () => {
    expect(
      equipInCourse(ANGULAR, {
        courseId: 'other',
        challengeType: 'llm',
        slotIndex: 2,
        itemId: 'ang-7',
      }),
    ).toBeUndefined();
    expect(equip(ANGULAR, { challengeType: 'llm', slotIndex: 7, itemId: 'ang-7' })).toBeUndefined();
  });

  it('returns the unit to the available stock when unequipping', () => {
    let course = equip(ANGULAR, { challengeType: 'theoretical', slotIndex: 1, itemId: 'ang-2' })!;
    expect(getAvailableQuantity(course, 'ang-2')).toBe(0);

    course = unequipInCourse(course, {
      courseId: COURSE_ID,
      challengeType: 'theoretical',
      slotIndex: 1,
    })!;
    expect(getAvailableQuantity(course, 'ang-2')).toBe(1);

    course = unequipInCourse(course, {
      courseId: COURSE_ID,
      challengeType: 'practical',
      slotIndex: 1,
    })!;
    expect(getAvailableQuantity(course, 'ang-2')).toBe(2);
    expect(slotIds(course, 'practical')).toEqual(['ang-1', null, null]);
  });

  it('ignores unequip on an empty slot', () => {
    const [, node] = COURSES_FIXTURE;

    expect(
      unequipInCourse(node, { courseId: node.courseId, challengeType: 'llm', slotIndex: 0 }),
    ).toBeUndefined();
  });
});
