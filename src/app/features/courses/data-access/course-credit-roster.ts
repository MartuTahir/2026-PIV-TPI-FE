import {
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
  type Signal,
} from '@angular/core';

import { PAGE_SIZE, persistedPageSize } from '../../../core/pagination';
import { CourseAiCreditsService } from './course-ai-credits.service';
import type { CourseCreditQuery, CreditRosterSort } from './course-ai-credit.models';

/** State shared by the two course tables that request the roster from LLM. */
export function createCourseCreditRoster(
  query: Signal<CourseCreditQuery | undefined>,
  initialSort: CreditRosterSort,
) {
  const service = inject(CourseAiCreditsService);
  const pageSize = persistedPageSize(PAGE_SIZE.dense);
  const search = signal('');
  const sort = signal<CreditRosterSort>(initialSort);
  const generation = signal(0);
  const filters = computed(() => ({
    query: query(),
    size: pageSize(),
    search: search().trim().slice(0, 120),
    sort: sort(),
  }));
  const page = linkedSignal({ source: filters, computation: () => 0 });
  const students = service.rosterResource(() => {
    generation();
    const current = filters();
    return (
      current.query && {
        ...current.query,
        page: page(),
        size: current.size,
        search: current.search,
        sort: current.sort,
      }
    );
  });
  const result = computed(() => (students.hasValue() ? students.value() : undefined));
  const total = computed(() => result()?.page.totalItems ?? 0);

  effect(() => {
    if (!query()) {
      students.set(undefined);
      return;
    }
    const response = result();
    if (response?.page.number === page()) {
      const last = Math.max(0, response.page.totalPages - 1);
      if (response.page.number > last) {
        untracked(() => page.set(last));
      }
    }
  });

  return {
    page,
    pageSize,
    search,
    sort,
    students,
    result,
    total,
    refresh: () => generation.update(value => value + 1),
  };
}
