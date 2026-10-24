import { describe, expect, it } from 'vitest';

import { MOCK_STUDENT } from './ai-consumption-users.fixture';
import { UserConsumption } from './ai-consumption.models';
import { CourseConsumption, coursesConsumptionOf, sortCourses } from './courses-consumption';

/** A student of the course `course` with the given consumption. */
function student(course: string, consumedUsd: string, calls = 1): UserConsumption {
  return { ...MOCK_STUDENT, courseCohortId: course, consumedUsd, calls };
}

/** A course row with only what the sort tests read. */
function course(id: string, consumedUsd: string | null): CourseConsumption {
  return {
    courseCohortId: id,
    allocatedUsd: '0.0000',
    consumedUsd,
    remainingUsd: '0.0000',
    calls: 0,
    tokens: 0,
  };
}

describe('coursesConsumptionOf', () => {
  it('coursesConsumptionOf_noRows_returnsNoCourse', () => {
    // GIVEN / WHEN / THEN
    expect(coursesConsumptionOf([])).toEqual([]);
  });

  it('coursesConsumptionOf_studentsOfTwoCourses_addsEachCourseExactlyInTheServiceOrder', () => {
    // GIVEN: course b is listed first, as the service sends the highest consumption first
    const rows = [student('b', '0.1000', 2), student('a', '0.0500'), student('b', '0.2000', 3)];

    // WHEN
    const courses = coursesConsumptionOf(rows);

    // THEN: no cent lost (0.1 + 0.2 is exact), and the courses keep their first appearance
    expect(courses.map(row => [row.courseCohortId, row.consumedUsd, row.calls])).toEqual([
      ['b', '0.3000', 5],
      ['a', '0.0500', 1],
    ]);
    expect(courses[0].allocatedUsd).toBe('100.0000');
    expect(courses[0].tokens).toBe(6_000);
  });

  it('coursesConsumptionOf_unreadableAmount_leavesThatSumUnknown', () => {
    // GIVEN
    const rows = [student('a', '1.0000'), student('a', 'n/a')];

    // WHEN
    const [only] = coursesConsumptionOf(rows);

    // THEN: a total that skipped it would read as exact while it is not
    expect(only.consumedUsd).toBeNull();
    expect(only.remainingUsd).toBe('66.5000');
  });

  it('coursesConsumptionOf_nullAmount_leavesThatSumUnknownWithoutThrowing', () => {
    // GIVEN: untyped null amount from the wire
    const rows = [
      { ...MOCK_STUDENT, courseCohortId: 'a', allocatedUsd: null as unknown as string },
    ];

    // WHEN
    const [only] = coursesConsumptionOf(rows);

    // THEN
    expect(only.allocatedUsd).toBeNull();
  });
});

describe('sortCourses', () => {
  const label = (row: CourseConsumption): string => row.courseCohortId;

  it('sortCourses_noSort_keepsTheServiceOrder', () => {
    // GIVEN
    const rows = [course('b', '2.0000'), course('a', '1.0000')];

    // WHEN / THEN
    expect(sortCourses(rows, null, label).map(label)).toEqual(['b', 'a']);
  });

  it('sortCourses_consumedAscending_putsAnUnknownSumLast', () => {
    // GIVEN
    const rows = [course('x', null), course('b', '2.0000'), course('a', '1.0000')];

    // WHEN / THEN
    expect(sortCourses(rows, { key: 'consumed', direction: 'asc' }, label).map(label)).toEqual([
      'a',
      'b',
      'x',
    ]);
  });

  it('sortCourses_consumedDescending_putsAnUnknownSumLast', () => {
    // GIVEN
    const rows = [course('x', null), course('b', '2.0000'), course('a', '1.0000')];

    // WHEN / THEN
    expect(sortCourses(rows, { key: 'consumed', direction: 'desc' }, label).map(label)).toEqual([
      'b',
      'a',
      'x',
    ]);
  });

  it('sortCourses_courseDescending_ordersByTheNameOnScreen', () => {
    // GIVEN
    const rows = [course('Álgebra', '1.0000'), course('Base de datos', '1.0000')];

    // WHEN / THEN
    expect(sortCourses(rows, { key: 'course', direction: 'desc' }, label).map(label)).toEqual([
      'Base de datos',
      'Álgebra',
    ]);
  });
});
