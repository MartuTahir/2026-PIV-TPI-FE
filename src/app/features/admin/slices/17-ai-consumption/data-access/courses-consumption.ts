import { DecimalUsd, compareUsd, sumUsd } from './decimal-usd';
import { UserConsumption } from './ai-consumption.models';
import { UsersSort } from './users-sort';

/** What the students of one course consumed together in the period. */
export interface CourseConsumption {
  courseCohortId: string;
  /** Sums of the students of the course, exact; null when an amount could not be read. */
  allocatedUsd: DecimalUsd | null;
  consumedUsd: DecimalUsd | null;
  remainingUsd: DecimalUsd | null;
  calls: number;
  tokens: number;
}

/**
 * Gathers the student rows of the users query into one row per course: the screen shows what each
 * course consumed, never what one student did. Courses keep the order in which the service first
 * listed them (highest consumption first).
 *
 * @param rows student rows, one per user and course, as the service returned them.
 * @returns one row per course.
 */
export function coursesConsumptionOf(rows: readonly UserConsumption[]): CourseConsumption[] {
  const byCourse = new Map<string, UserConsumption[]>();
  for (const row of rows) {
    const own = byCourse.get(row.courseCohortId);
    if (own) {
      own.push(row);
    } else {
      byCourse.set(row.courseCohortId, [row]);
    }
  }
  return [...byCourse].map(([courseCohortId, own]) => ({
    courseCohortId,
    allocatedUsd: sumUsd(own.map(row => row.allocatedUsd)),
    consumedUsd: sumUsd(own.map(row => row.consumedUsd)),
    remainingUsd: sumUsd(own.map(row => row.remainingUsd)),
    calls: own.reduce((total, row) => total + row.calls, 0),
    tokens: own.reduce((total, row) => total + row.tokens, 0),
  }));
}

/**
 * Sorts every course row, not only the page on screen, by the column the admin picked. Money is
 * compared exactly and an amount that could not be read goes last; the course as the Spanish text on
 * screen. The sort is stable: courses that tie keep the order of the service.
 *
 * @param rows course rows, in the order of the service.
 * @param sort column and direction; null keeps the order of the service.
 * @param courseLabel name on screen of the course of a row.
 * @returns a new sorted array.
 */
export function sortCourses(
  rows: readonly CourseConsumption[],
  sort: UsersSort | null,
  courseLabel: (row: CourseConsumption) => string,
): CourseConsumption[] {
  if (!sort) {
    return [...rows];
  }
  const sign = sort.direction === 'asc' ? 1 : -1;
  const compare = comparatorOf(sort.key, courseLabel);
  return [...rows].sort((a, b) => compare(a, b) * sign);
}

function comparatorOf(
  key: UsersSort['key'],
  courseLabel: (row: CourseConsumption) => string,
): (a: CourseConsumption, b: CourseConsumption) => number {
  switch (key) {
    case 'allocated':
      return (a, b) => compareAmounts(a.allocatedUsd, b.allocatedUsd);
    case 'consumed':
      return (a, b) => compareAmounts(a.consumedUsd, b.consumedUsd);
    case 'remaining':
      return (a, b) => compareAmounts(a.remainingUsd, b.remainingUsd);
    case 'calls':
      return (a, b) => a.calls - b.calls;
    case 'tokens':
      return (a, b) => a.tokens - b.tokens;
    default:
      return (a, b) => courseLabel(a).localeCompare(courseLabel(b), 'es');
  }
}

/** `compareUsd` reads an empty text as an amount it cannot read, so a null sum goes last too. */
function compareAmounts(a: DecimalUsd | null, b: DecimalUsd | null): number {
  return compareUsd(a ?? '', b ?? '');
}
