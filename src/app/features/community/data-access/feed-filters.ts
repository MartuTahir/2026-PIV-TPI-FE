import { FeedQuery, FeedView, viewOfTab } from './feed-view';

/** Query param that keeps the full list open even with no filter («Ver todo» of a discovery section). */
export const BROWSE_QUERY_PARAM = 'browse';

/** A filter the person has on, shown as a removable chip. */
export interface ActiveFilter {
  kind: 'q' | 'tag' | 'status';
  value: string;
}

/**
 * The status filter of the hero is the view of the tab: «Todas» (recent and popular) is no filter.
 * @param query the filters of the feed
 * @returns the status to show in the select
 */
export function statusOfQuery(query: FeedQuery): FeedView {
  return viewOfTab(query.tab);
}

/**
 * The filters that narrow the feed, in the order the chips show them.
 * @param query the filters of the feed
 * @returns one entry per filter that is on
 */
export function activeFilters(query: FeedQuery): ActiveFilter[] {
  const filters: ActiveFilter[] = [];
  if (query.q) filters.push({ kind: 'q', value: query.q });
  if (query.tag) filters.push({ kind: 'tag', value: query.tag });
  const status = statusOfQuery(query);
  if (status !== 'all') filters.push({ kind: 'status', value: status });
  return filters;
}

/**
 * Whether the page shows the discovery sections instead of the list: only with no search, no tag,
 * no status and no explicit «see all». Any of them turns the page into a results page.
 * @param query the filters of the feed
 * @param browse whether the person asked for the full list
 * @returns true for the default state
 */
export function isDiscoveryState(query: FeedQuery, browse: boolean): boolean {
  return !browse && activeFilters(query).length === 0;
}
