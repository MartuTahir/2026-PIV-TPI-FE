import { compareUsd } from './decimal-usd';
import { CoursePool, UserConsumption, UsersConsumption } from './ai-consumption.models';

/** Column of the users tables an admin can sort by. */
export type UsersSortKey =
  'user' | 'course' | 'allocated' | 'consumed' | 'remaining' | 'calls' | 'tokens';

/** Sort the admin picked on a column header. */
export interface UsersSort {
  readonly key: UsersSortKey;
  readonly direction: 'asc' | 'desc';
}

/** Keys of the columns that sort, to read the `sortChange` of the table safely. */
const SORT_KEYS: readonly UsersSortKey[] = [
  'user',
  'course',
  'allocated',
  'consumed',
  'remaining',
  'calls',
  'tokens',
];

/**
 * Reads the `{ key, direction }` the generic table emits when a header is clicked. The professors
 * table calls the consumed column `cost`, so it is read as `consumed`.
 *
 * @param key column key of the table.
 * @param direction direction the table reports.
 * @returns the sort, or null for a column that does not sort.
 */
export function toUsersSort(key: string, direction: string): UsersSort | null {
  const column = key === 'cost' ? 'consumed' : key === 'professor' ? 'user' : key;
  if (!(SORT_KEYS as readonly string[]).includes(column)) {
    return null;
  }
  return { key: column as UsersSortKey, direction: direction === 'desc' ? 'desc' : 'asc' };
}

/** Labels the text columns sort by: the names on screen, not the ids. */
export interface UsersSortLabels {
  readonly user: (row: UserConsumption) => string;
  readonly course: (row: UserConsumption) => string;
}

/**
 * Sorts every row of a role, not only the page on screen: llm-service only answers in its own
 * order (highest consumption first), so the screen asks for all the rows and sorts them here.
 * Money is compared exactly; names and courses as Spanish text, the same way the generic table
 * compares them, so the page it receives is already in the order it would draw. The sort is
 * stable: rows that tie keep the order of the service.
 *
 * @param rows rows of the role, in the order of the service.
 * @param sort column and direction; null keeps the order of the service.
 * @param labels names on screen of the user and course of a row.
 * @returns a new sorted array.
 */
export function sortUsers(
  rows: readonly UserConsumption[],
  sort: UsersSort | null,
  labels: UsersSortLabels,
): UserConsumption[] {
  if (!sort) {
    return [...rows];
  }
  const sign = sort.direction === 'asc' ? 1 : -1;
  const compare = comparatorOf(sort.key, labels);
  return [...rows].sort((a, b) => compare(a, b) * sign);
}

function comparatorOf(
  key: UsersSortKey,
  labels: UsersSortLabels,
): (a: UserConsumption, b: UserConsumption) => number {
  switch (key) {
    case 'user':
      return (a, b) => labels.user(a).localeCompare(labels.user(b), 'es');
    case 'course':
      return (a, b) => labels.course(a).localeCompare(labels.course(b), 'es');
    case 'allocated':
      return (a, b) => compareUsd(a.allocatedUsd, b.allocatedUsd);
    case 'consumed':
      return (a, b) => compareUsd(a.consumedUsd, b.consumedUsd);
    case 'remaining':
      return (a, b) => compareUsd(a.remainingUsd, b.remainingUsd);
    case 'calls':
      return (a, b) => a.calls - b.calls;
    case 'tokens':
      return (a, b) => a.tokens - b.tokens;
  }
}

/**
 * Joins the pages of one query into a single answer: every row in the order of the service, and
 * each course pool once (the same course may come in more than one page).
 *
 * @param pages answers of the pages, from the first to the last.
 * @returns one answer with every row; its page says there is a single page with all of them.
 */
export function mergeUsersPages(pages: readonly UsersConsumption[]): UsersConsumption {
  const [first] = pages;
  const items = pages.flatMap(page => page.items);
  const pools = new Map<string, CoursePool>();
  for (const pool of pages.flatMap(page => page.coursePools)) {
    if (!pools.has(pool.courseCohortId)) {
      pools.set(pool.courseCohortId, pool);
    }
  }
  return {
    ...first,
    items,
    coursePools: [...pools.values()],
    page: { number: 0, size: items.length, totalItems: items.length, totalPages: 1 },
  };
}
