import { inject, InjectionToken } from '@angular/core';

/**
 * Where the professor's course market lives: `/courses/:courseId/market` under the course shell.
 */
export const MANAGE_MARKET_BASE = new InjectionToken<(courseId: string) => string[]>(
  'MANAGE_MARKET_BASE',
  {
    providedIn: 'root',
    factory:
      () =>
      (courseId: string): string[] => ['/courses', courseId, 'market'],
  },
);

/** Builds the router commands of a screen of the course market, e.g. `link(id, 'goals', goalId)`. */
export function injectManageMarketLink(): (
  courseId: string,
  ...segments: (string | number)[]
) => (string | number)[] {
  const base = inject(MANAGE_MARKET_BASE);
  return (courseId, ...segments) => [...base(courseId), ...segments];
}
