import { UserVote } from './community.models';
import {
  DEFAULT_FEED_PAGE_SIZE,
  DEFAULT_FEED_TAB,
  FEED_PAGE_SIZES,
  FEED_TABS,
  FeedPost,
  FeedTab,
  PostType,
} from './feed.models';

/** Filters of the feed, as the screen holds them. `page` is zero based. */
export interface FeedQuery {
  tab: FeedTab;
  q: string;
  tag: string;
  page: number;
  size: number;
}

/** The single status a card shows (Resuelta / Respondida / Sin respuesta). */
export type FeedCardStatus = 'resolved' | 'answered' | 'unanswered';

/** What a feed card shows, already split into parts so the template never joins strings. */
export interface FeedCard {
  id: string;
  title: string;
  status: FeedCardStatus;
  isFeatured: boolean;
  isHidden: boolean;
  /** At most {@link MAX_CARD_TAGS}; the rest is {@link extraTagCount}. */
  tags: string[];
  extraTagCount: number;
  authorName: string;
  /** Presigned photo URL from users-service, or null: the avatar falls back to initials. */
  avatarUrl: string | null;
  /** ISO instant, for the `<time datetime>` attribute. */
  createdAt: string;
  /** "hace 2 horas", in the active language. */
  createdAgo: string;
  score: number;
  answersCount: number;
  /** The viewer's vote; 0 while the backend does not send it. */
  myVote: UserVote;
  /** Plain-text start of the body, or null to show none. */
  excerpt: string | null;
  /** To tell the viewer's own post apart: nobody votes their own content. */
  authorUserId: string;
  /** Only questions can be featured. */
  postType: PostType;
  /** A locked post takes no votes. */
  isLocked: boolean;
}

interface ParamReader {
  get(name: string): string | null;
}

/** Tags a card shows before "+N", so every card keeps the same height. */
export const MAX_CARD_TAGS = 2;

/** Characters of the excerpt a card carries; the CSS clamp still decides how many lines show. */
export const MAX_CARD_EXCERPT = 160;

/** Longest `q` the backend accepts. */
const MAX_QUERY_LENGTH = 200;

/**
 * Reads the feed filters from the URL. Anything unknown or malformed falls back to its default, so
 * a hand-edited or old link still opens a working feed. The URL page is one based, for people.
 * @param params the query parameters of the route
 * @returns the filters to show and request
 */
export function parseFeedQuery(params: ParamReader): FeedQuery {
  const tab = params.get('tab');
  const page = Number(params.get('page'));
  const size = Number(params.get('size'));
  return {
    tab: isFeedTab(tab) ? tab : DEFAULT_FEED_TAB,
    q: (params.get('q') ?? '').trim().slice(0, MAX_QUERY_LENGTH),
    tag: (params.get('tag') ?? '').trim(),
    page: Number.isInteger(page) && page >= 1 ? page - 1 : 0,
    size: (FEED_PAGE_SIZES as readonly number[]).includes(size) ? size : DEFAULT_FEED_PAGE_SIZE,
  };
}

/**
 * Turns the filters into query parameters for the router. A default becomes `null`, which removes
 * it from the URL, so a clean feed has a clean URL.
 * @param query the filters
 * @returns the parameters to merge into the current URL
 */
export function toFeedQueryParams(query: FeedQuery): Record<string, string | number | null> {
  return {
    tab: query.tab === DEFAULT_FEED_TAB ? null : query.tab,
    q: query.q || null,
    tag: query.tag || null,
    page: query.page > 0 ? query.page + 1 : null,
    size: query.size === DEFAULT_FEED_PAGE_SIZE ? null : query.size,
  };
}

/**
 * Cuts a text at a word boundary with an ellipsis, so the DOM never carries a long body.
 * @param text the plain-text start of the body
 * @param max the most characters to keep, ellipsis included
 * @returns the text, or itself when it already fits
 */
export function capExcerpt(text: string, max = MAX_CARD_EXCERPT): string {
  const clean = text.trim().replace(/\s+/g, ' ');
  if (clean.length <= max) return clean;
  const room = clean.slice(0, max - 1);
  const lastSpace = room.lastIndexOf(' ');
  // Mid-word only when the first word alone is longer than the cap.
  const cut = lastSpace > 0 ? room.slice(0, lastSpace) : room;
  return `${cut.replace(/[\s.,;:!?-]+$/, '')}…`;
}

/**
 * Builds the card of a post.
 * @param post the post as the backend sends it
 * @param now the instant the relative time is measured from
 * @param locale the active locale, e.g. `es-AR`
 * @returns the parts the card shows
 */
export function toFeedCard(post: FeedPost, now: Date, locale: string): FeedCard {
  return {
    id: post.id,
    title: post.title,
    status: statusOf(post),
    isFeatured: post.isFeatured,
    isHidden: post.status === 'HIDDEN',
    tags: post.tags.slice(0, MAX_CARD_TAGS).map(tag => tag.name),
    extraTagCount: Math.max(post.tags.length - MAX_CARD_TAGS, 0),
    authorName: post.author.displayName,
    avatarUrl: post.author.avatarUrl,
    createdAt: post.createdAt,
    createdAgo: relativeTime(post.createdAt, now, locale),
    score: post.score,
    answersCount: post.answersCount,
    myVote: post.myVote ?? 0,
    excerpt: post.excerpt?.trim() ? capExcerpt(post.excerpt) : null,
    authorUserId: post.author.userId,
    postType: post.postType,
    isLocked: post.status === 'LOCKED',
  };
}

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;
const MONTH = 30 * DAY;
const YEAR = 365 * DAY;

/**
 * How long ago something happened ("hace 2 horas", "ayer"), in the given locale.
 * @param iso the instant, ISO 8601
 * @param now the instant to measure from
 * @param locale the active locale
 * @returns the text, or empty for an unreadable date
 */
export function relativeTime(iso: string, now: Date, locale: string): string {
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return '';
  // A server clock slightly ahead of the browser must not read as the future.
  const elapsed = Math.max((now.getTime() - then) / 1000, 0);
  const format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  if (elapsed < MINUTE) return format.format(0, 'second');
  if (elapsed < HOUR) return format.format(-Math.floor(elapsed / MINUTE), 'minute');
  if (elapsed < DAY) return format.format(-Math.floor(elapsed / HOUR), 'hour');
  if (elapsed < WEEK) return format.format(-Math.floor(elapsed / DAY), 'day');
  if (elapsed < MONTH) return format.format(-Math.floor(elapsed / WEEK), 'week');
  if (elapsed < YEAR) return format.format(-Math.floor(elapsed / MONTH), 'month');
  return format.format(-Math.floor(elapsed / YEAR), 'year');
}

function isFeedTab(value: string | null): value is FeedTab {
  return (FEED_TABS as readonly string[]).includes(value ?? '');
}

function statusOf(post: FeedPost): FeedCardStatus {
  if (post.hasAcceptedAnswer) return 'resolved';
  return post.answersCount > 0 ? 'answered' : 'unanswered';
}

/**
 * Query parameters that carry the forum and the tab of the feed to the question editor and back, so
 * leaving the editor lands on the same view. A missing forum or the default tab is left out (`null`
 * drops it from the URL).
 * @param forumId the selected forum, if any
 * @param tab the active tab of the feed
 * @returns the parameters to put on the link or navigation
 */
export function toFeedReturnParams(
  forumId: string | null | undefined,
  tab: FeedTab,
): Record<string, string | null> {
  return { foro: forumId ?? null, tab: tab === DEFAULT_FEED_TAB ? null : tab };
}

/** Views of the «Explorar» list, in the order the screen shows them. */
export const FEED_VIEWS = ['all', 'featured', 'answered', 'unanswered', 'resolutions'] as const;

export type FeedView = (typeof FEED_VIEWS)[number];

/**
 * The view a tab belongs to: «Todas» holds the two sorts (recent and popular), every other tab is a
 * view of its own.
 * @param tab the tab of the feed
 * @returns the view to mark as current
 */
export function viewOfTab(tab: FeedTab): FeedView {
  return tab === 'recent' || tab === 'popular' ? 'all' : tab;
}

/**
 * The tab a view opens on: «Todas» starts on the default sort.
 * @param view the view the person picked
 * @returns the tab to request
 */
export function tabOfView(view: FeedView): FeedTab {
  return view === 'all' ? DEFAULT_FEED_TAB : view;
}
