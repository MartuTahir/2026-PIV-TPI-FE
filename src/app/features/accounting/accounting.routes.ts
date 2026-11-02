import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes, UrlMatchResult, UrlSegment } from '@angular/router';

import { primaryRole } from '../../core/layout/navigation/navigation';
import { TokenStoreService } from '../../core/services/token-store.service';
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

/** Sub-path of the course inventory for each view of `/accounting`. */
const COURSE_INVENTORY_PATHS: Record<string, string[]> = {
  inventory: ['equipment'],
  movements: ['movements'],
};

/**
 * A student's wallet and inventory live in each course. A link that names its course (`?course=`)
 * lands there; without one, they go to the course they opened last. Other roles keep the global
 * hub with its course picker.
 */
const toCourseInventory: CanActivateFn = (route, state) => {
  const { course, ...queryParams } = route.queryParams as Record<string, string>;
  const sub = COURSE_INVENTORY_PATHS[route.paramMap.get('view') ?? ''] ?? [];
  if (!course) return toLastCourse('inventory', ...sub)(route, state);
  if (primaryRole(inject(TokenStoreService).roles()) !== 'STUDENT') return true;
  return inject(Router).createUrlTree(['/courses', course, 'inventory', ...sub], {
    queryParams,
    fragment: route.fragment ?? undefined,
  });
};

/**
 * Same page under `/courses/:cohortId/inventory`: the wallet at the root, then `equipment` and
 * `movements`. The first URL is new, so it reads as what it shows.
 */
export function courseInventoryMatcher(segments: UrlSegment[]): UrlMatchResult | null {
  if (segments.length === 0) {
    return { consumed: [] };
  }
  const [section] = segments;
  if (segments.length !== 1 || !['equipment', 'movements'].includes(section.path)) return null;
  const view = section.path === 'equipment' ? new UrlSegment('inventory', {}) : section;
  return { consumed: segments, posParams: { view } };
}

export const COURSE_INVENTORY_ROUTES: Routes = [
  { matcher: courseInventoryMatcher, component: AccountingPageComponent },
];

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
