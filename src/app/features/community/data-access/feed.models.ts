/**
 * Contract of `GET /api/community/cohorts/{cohortId}/posts` (backend `FEED.md`), already in
 * camelCase: the case-converter interceptor maps the snake_case body.
 */

import { UserVote } from './community.models';

/** Feed tabs, in the order the screen shows them. `recent` is the backend default. */
export const FEED_TABS = [
  'popular',
  'recent',
  'answered',
  'unanswered',
  'featured',
  'resolutions',
] as const;

export type FeedTab = (typeof FEED_TABS)[number];

/** Author filter for feed queries: `'students'` drops the posts written by staff. */
export type FeedAuthorScope = 'students';

export const DEFAULT_FEED_TAB: FeedTab = 'recent';

/** Sizes the feed pager offers (kit standard); the feed starts on {@link DEFAULT_FEED_PAGE_SIZE}. */
export const FEED_PAGE_SIZES = [10, 12, 20] as const;

export const DEFAULT_FEED_PAGE_SIZE = 12;

export type PostType = 'QUESTION' | 'CHALLENGE_RESOLUTION';

/** Author as the backend resolves it: real name, "Usuario desconocido", "Usuario desactivado" or "Usuario". */
export interface PostAuthor {
  userId: string;
  displayName: string;
  /** Presigned for one hour, or null. */
  avatarUrl: string | null;
}

export interface FeedTag {
  id: string;
  name: string;
  normalizedName: string;
  usageCount: number;
}

/** An attachment of a feed post (backend `FEED.md`), ordered by upload. */
export interface FeedAttachment {
  id: string;
  filename: string;
  fileSize: number;
  /** Presigned GET for one hour, only for images (png, jpg); null otherwise. */
  previewUrl: string | null;
}

export interface FeedPost {
  id: string;
  forumId: string;
  postType: PostType;
  title: string;
  /** `OPEN`, or `HIDDEN` for the viewers allowed to see hidden posts. */
  status: string;
  author: PostAuthor;
  tags: FeedTag[];
  score: number;
  answersCount: number;
  isFeatured: boolean;
  hasAcceptedAnswer: boolean;
  createdAt: string;
  /** The viewer's vote (backend #139); missing until the backend sends it, read as no vote. */
  myVote?: UserVote;
  /** Plain-text start of the body, at most 200 characters (backend #140); missing or null: none. */
  excerpt?: string | null;
  /** Always sent by the backend; missing on older backends, read as none. */
  attachments?: FeedAttachment[];
  /** A teacher validated this post (a challenge resolution); missing on older backends, read as false. */
  isTeacherValidated?: boolean;
}

/** One page of the feed. `page` is zero based and `total` counts every match, not only the page. */
export interface FeedPage {
  items: FeedPost[];
  page: number;
  size: number;
  total: number;
  /** Resolutions matching filters not visible yet to the viewer (D18, HU-C7.2); only in the resolutions tab. */
  lockedCount?: number | null;
  /** Estimated release ISO timestamp for the locked resolutions of a single challenge. */
  unlocksAt?: string | null;
}
