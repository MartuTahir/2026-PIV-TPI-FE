import {
  ConsumptionSort,
  ConsumptionSortColumn,
  CoursePool,
  UsersConsumption,
} from './ai-consumption.models';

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
 * Column llm-service sorts each header by (4.119.0). The user and the course are named by other
 * services, so llm-service cannot sort them: their headers do not sort.
 */
const SERVER_COLUMNS: Readonly<Partial<Record<UsersSortKey, ConsumptionSortColumn>>> = {
  allocated: 'allocated_usd',
  consumed: 'consumed_usd',
  remaining: 'remaining_usd',
  calls: 'calls',
  tokens: 'tokens',
};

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

/**
 * The sort llm-service applies to every row before it pages, so an arrow orders the whole tab and
 * not only the page on screen.
 *
 * @param sort column and direction the admin picked; null keeps the service order.
 * @returns the sort to send, or null for the service order (highest consumption first) and for a
 *   column llm-service cannot sort.
 */
export function toConsumptionSort(sort: UsersSort | null): ConsumptionSort | null {
  const column = sort ? SERVER_COLUMNS[sort.key] : undefined;
  return sort && column ? { column, direction: sort.direction } : null;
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
