import { Routes, UrlMatchResult, UrlSegment } from '@angular/router';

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

/**
 * `/accounting` is the wallet of Economía, `/accounting/movements` the full list of its movements
 * (`?scope=auctions` for the auctions only) and `/accounting/inventory` its inventory.
 */
export const ACCOUNTING_ROUTES: Routes = [
  { matcher: accountingViewMatcher, component: AccountingPageComponent },
];
