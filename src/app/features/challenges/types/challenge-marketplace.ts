import { ChallengeDifficulty, ChallengeType } from './challenge-response';

/**
 * One theoretical challenge a professor shared in the challenge marketplace (G09-HU46).
 * The case-converter interceptor maps the snake_case wire fields to these names.
 */
export interface MarketplaceChallenge {
  /** Shared challenge UUID. */
  id: string;
  title: string;
  difficulty: ChallengeDifficulty;
  /** Only `THEORETICAL` is shared in this delivery. */
  type: ChallengeType;
  /** Authoring professor UUID; the author name is not resolved in this delivery. */
  authorId: string;
  /** Version number frozen when the challenge was published; a copy starts from it. */
  sourceVersion: number;
  /** Publication identity; changes every time the owner publishes again. */
  sharingId: string;
  /** ISO-8601 instant the challenge was published to the marketplace. */
  sharedAt: string;
}

/** One server page of the marketplace catalog, ordered by `sharedAt` descending. */
export interface MarketplacePage {
  content: MarketplaceChallenge[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/** Result of `PUT /engine-challenge/challenges/{id}/sharing`. */
export interface MarketplaceSharing {
  challengeId: string;
  sharingId: string;
  sharedAt: string;
  /** Version number frozen in the marketplace. */
  sharedVersion: number;
}

/** Difficulty filter value; `ALL` sends no difficulty to the server. */
export type MarketplaceDifficultyFilter = ChallengeDifficulty | 'ALL';

/** Server-side filters of `GET /engine-challenge/challenges/marketplace`. */
export interface MarketplaceFilters {
  /** Partial, case-insensitive title match; blank sends no filter. */
  title?: string;
  difficulty?: MarketplaceDifficultyFilter;
  /** Exact authoring professor UUID, sent as `author`; blank sends no filter. */
  author?: string;
  /** Zero-based page index. */
  page: number;
  /** Page size accepted by the server, from 1 to {@link MARKETPLACE_MAX_PAGE_SIZE}. */
  size: number;
}

/** Largest page the engine accepts for the marketplace catalog. */
export const MARKETPLACE_MAX_PAGE_SIZE = 100;

/** Difficulties offered by the filter, in display order. */
export const MARKETPLACE_DIFFICULTIES: readonly ChallengeDifficulty[] = [
  'BASIC',
  'MEDIUM',
  'ADVANCED',
];
