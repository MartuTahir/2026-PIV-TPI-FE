import { HttpResourceRef } from '@angular/common/http';
import { ResourceRef, Signal, computed } from '@angular/core';

import {
  AllUsersQuery,
  ConsumptionSort,
  CoursesConsumption,
  CoursesPageQuery,
  StudentCourseConsumption,
  UserConsumption,
  UsersConsumption,
  UsersPageQuery,
} from '../data-access/ai-consumption.models';
import { compareUsd, sumUsd } from '../data-access/decimal-usd';

/** Every query a page of the screen asked, in order, by endpoint. */
export interface ConsumptionQueries {
  users: UsersPageQuery[];
  courses: CoursesPageQuery[];
  detail: AllUsersQuery[];
}

/** What the fake answers: the rows llm-service holds for the role on display, and its state. */
export interface FakeConsumptionState {
  /** Rows of the role, in the order of the service (highest consumption first). */
  answer: Signal<UsersConsumption | undefined>;
  error: Signal<unknown>;
  loading: Signal<boolean>;
  reload: () => void;
}

const FIGURES: Readonly<Record<ConsumptionSort['column'], keyof StudentCourseConsumption>> = {
  allocated_usd: 'allocatedUsd',
  consumed_usd: 'consumedUsd',
  remaining_usd: 'remainingUsd',
  calls: 'calls',
  tokens: 'tokens',
};

function compareFigure(
  a: StudentCourseConsumption | UserConsumption,
  b: StudentCourseConsumption | UserConsumption,
  sort: ConsumptionSort,
): number {
  const field = FIGURES[sort.column];
  const left = a[field];
  const right = b[field];
  const order =
    typeof left === 'number' && typeof right === 'number'
      ? left - right
      : compareUsd(String(left), String(right));
  return sort.direction === 'desc' ? -order : order;
}

/** One page of rows, sorted as llm-service sorts them (stable: a tie keeps the order it had). */
function pageOf<T extends StudentCourseConsumption | UserConsumption>(
  rows: readonly T[],
  sort: ConsumptionSort | null,
  page: number,
  size: number,
): { items: T[]; totalItems: number; totalPages: number } {
  const sorted = sort ? [...rows].sort((a, b) => compareFigure(a, b, sort)) : [...rows];
  return {
    items: sorted.slice(page * size, page * size + size),
    totalItems: sorted.length,
    totalPages: Math.max(1, Math.ceil(sorted.length / size)),
  };
}

/**
 * The student rows summed per course, as `GET /admin/consumption/courses` answers them: highest
 * consumption first without a sort, a tie by course.
 *
 * @param rows student rows, one per user and course.
 * @returns one row per course.
 */
export function coursesOf(rows: readonly UserConsumption[]): StudentCourseConsumption[] {
  const byCourse = new Map<string, UserConsumption[]>();
  for (const row of rows) {
    byCourse.set(row.courseCohortId, [...(byCourse.get(row.courseCohortId) ?? []), row]);
  }
  return [...byCourse]
    .map(([courseCohortId, own]) => ({
      courseCohortId,
      allocatedUsd: sumUsd(own.map(row => row.allocatedUsd)) ?? '0.0000',
      consumedUsd: sumUsd(own.map(row => row.consumedUsd)) ?? '0.0000',
      remainingUsd: sumUsd(own.map(row => row.remainingUsd)) ?? '0.0000',
      calls: own.reduce((total, row) => total + row.calls, 0),
      tokens: own.reduce((total, row) => total + row.tokens, 0),
    }))
    .sort(
      (a, b) =>
        compareUsd(b.consumedUsd, a.consumedUsd) ||
        a.courseCohortId.localeCompare(b.courseCohortId),
    );
}

function resourceOf<T>(
  state: FakeConsumptionState,
  value: Signal<T | undefined>,
  asked: Signal<boolean>,
): HttpResourceRef<T | undefined> {
  return {
    value: computed(() => (state.error() ? undefined : value())),
    hasValue: () => !state.error() && value() !== undefined,
    error: state.error,
    isLoading: computed(() => asked() && state.loading()),
    reload: () => {
      state.reload();
      return true;
    },
  } as unknown as HttpResourceRef<T | undefined>;
}

/**
 * The three reads of the users screen over the rows of `state`, as llm-service 4.119.0 answers
 * them: a sorted page of users, a sorted page of courses, and every row of one professor.
 *
 * @param state rows of the role on display and the state of the requests.
 * @param queries where each query the screen asks is recorded.
 * @returns the methods of `AiConsumptionService` the screen calls.
 */
export function fakeConsumptionPages(
  state: FakeConsumptionState,
  queries: ConsumptionQueries,
): {
  usersPageResource: (
    query: () => UsersPageQuery | undefined,
  ) => HttpResourceRef<UsersConsumption | undefined>;
  coursesPageResource: (
    query: () => CoursesPageQuery | undefined,
  ) => HttpResourceRef<CoursesConsumption | undefined>;
  allUsersResource: (
    query: () => AllUsersQuery | undefined,
  ) => ResourceRef<UsersConsumption | undefined>;
} {
  const rowsOf = (role: 'PROFESSOR' | 'STUDENT', courseCohortId?: string): UserConsumption[] => {
    const answer = state.answer();
    if (answer?.role !== role) {
      return [];
    }
    return answer.items.filter(row => !courseCohortId || row.courseCohortId === courseCohortId);
  };
  return {
    usersPageResource: (query): HttpResourceRef<UsersConsumption | undefined> => {
      const current = computed(() => {
        const asked = query();
        if (asked) {
          queries.users.push(asked);
        }
        return asked;
      });
      const value = computed<UsersConsumption | undefined>(() => {
        const asked = current();
        const answer = state.answer();
        if (!asked || answer?.role !== asked.role || state.loading()) {
          return undefined;
        }
        const page = pageOf(
          rowsOf(asked.role, asked.courseCohortId),
          asked.sort,
          asked.page,
          asked.size,
        );
        return {
          ...answer,
          items: page.items,
          page: {
            number: asked.page,
            size: asked.size,
            totalItems: page.totalItems,
            totalPages: page.totalPages,
          },
        };
      });
      return resourceOf(
        state,
        value,
        computed(() => current() !== undefined),
      );
    },
    coursesPageResource: (query): HttpResourceRef<CoursesConsumption | undefined> => {
      const current = computed(() => {
        const asked = query();
        if (asked) {
          queries.courses.push(asked);
        }
        return asked;
      });
      const value = computed<CoursesConsumption | undefined>(() => {
        const asked = current();
        const answer = state.answer();
        if (!asked || answer?.role !== 'STUDENT' || state.loading()) {
          return undefined;
        }
        const courses = coursesOf(rowsOf('STUDENT', asked.courseCohortId));
        const page = pageOf(courses, asked.sort, asked.page, asked.size);
        return {
          includeNonAi: answer.includeNonAi,
          estimated: answer.estimated,
          items: page.items,
          coursePools: answer.coursePools,
          page: {
            number: asked.page,
            size: asked.size,
            totalItems: page.totalItems,
            totalPages: page.totalPages,
          },
        };
      });
      return resourceOf(
        state,
        value,
        computed(() => current() !== undefined),
      );
    },
    allUsersResource: (query): ResourceRef<UsersConsumption | undefined> => {
      const current = computed(() => {
        const asked = query();
        if (asked) {
          queries.detail.push(asked);
        }
        return asked;
      });
      const value = computed<UsersConsumption | undefined>(() => {
        const asked = current();
        const answer = state.answer();
        if (!asked || !answer || state.loading()) {
          return undefined;
        }
        const items = rowsOf(asked.role, asked.courseCohortId).filter(
          row => !asked.userId || row.userId === asked.userId,
        );
        return {
          ...answer,
          items,
          page: { number: 0, size: items.length, totalItems: items.length, totalPages: 1 },
        };
      });
      return resourceOf(
        state,
        value,
        computed(() => current() !== undefined),
      );
    },
  };
}
