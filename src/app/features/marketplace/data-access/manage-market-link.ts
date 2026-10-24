import { inject, InjectionToken } from '@angular/core';

/**
 * Where the professor's course market lives: `/marketplace/manage/:courseId` on its own, or under
 * the course shell (`/courses/:courseId/market`) when it is embedded there. The embedding route
 * overrides this token, so every link of the market pages stays inside whichever one is showing.
 */
export const MANAGE_MARKET_BASE = new InjectionToken<(courseId: string) => string[]>(
  'MANAGE_MARKET_BASE',
  {
    providedIn: 'root',
    factory:
      () =>
      (courseId: string): string[] => ['/marketplace/manage', courseId],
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
