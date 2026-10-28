import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes, UrlMatchResult, UrlSegment } from '@angular/router';

import { toLastCourse } from '../courses/data-access/course-access.guard';
import { AccountingPageComponent } from './pages/accounting-page/accounting-page.component';

/** Sections of Economía with a path of their own; the wallet is the empty path. */
const SECTION_PATHS = new Set(['movements', 'inventory']);

/**
 * Matches the wallet (`''`) and its `movements` and `inventory` sections with a single route, and
 * hands the section over as the `view` parameter. One route means one page instance: the router
 * keeps it when the student switches tabs, so its resources keep what they already loaded instead
 * of asking for it again.
 * @param segments the URL segments left under `/accounting`
 * @returns the match, or `null` for any other path
 */
export function accountingViewMatcher(segments: UrlSegment[]): UrlMatchResult | null {
  if (segments.length === 0) {
    return { consumed: [] };
  }
  const [section] = segments;
  return segments.length === 1 && SECTION_PATHS.has(section.path)
    ? { consumed: segments, posParams: { view: section } }
    : null;
}

/** Sub-path of "Mi inventario" in the course market for each view of `/accounting`. */
const COURSE_INVENTORY_PATHS: Record<string, string[]> = {
  inventory: ['equipment'],
  movements: ['movements'],
};

/**
 * NAV-12: Economía lives in each course market ("Mi inventario"). A link that names its course
 * (`?course=`) lands there; without one, a student goes to the course they opened last, and other
 * roles keep the global hub with its course picker.
 */
const toCourseInventory: CanActivateFn = (route, state) => {
  const { course, ...queryParams } = route.queryParams as Record<string, string>;
  const sub = COURSE_INVENTORY_PATHS[route.paramMap.get('view') ?? ''] ?? [];
  // NAV-15: without a course, a student lands on the inventory of the course they opened last.
  if (!course) return toLastCourse('market', 'inventory', ...sub)(route, state);
  return inject(Router).createUrlTree(['/courses', course, 'market', 'inventory', ...sub], {
    queryParams,
  });
};

/**
 * `/accounting` is the wallet of Economía, `/accounting/movements` the full list of its movements
 * (`?scope=auctions` for the auctions only) and `/accounting/inventory` its inventory.
 */
export const ACCOUNTING_ROUTES: Routes = [
  {
    matcher: accountingViewMatcher,
    canActivate: [toCourseInventory],
    component: AccountingPageComponent,
  },
];
