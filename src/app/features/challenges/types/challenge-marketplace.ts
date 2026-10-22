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
  /** Authoring professor UUID; the page resolves it to a name through users-service (G09-HU41). */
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

/** One student-visible question in a shared challenge preview; no correction key is returned. */
export interface MarketplacePreviewQuestion {
  order: number;
  points: number | null;
  type: string;
  statement: string;
  /** Free-form student-visible payload; consumers must narrow its shape before reading it. */
  payload: unknown;
}

/** Current content descriptor combined with the marketplace publication metadata. */
export interface MarketplacePreview {
  id: string;
  title: string;
  difficulty: ChallengeDifficulty;
  type: ChallengeType;
  authorId: string;
  sourceVersion: number;
  sharingId: string;
  sharedAt: string;
  /** False when the content revision differs from the revision frozen at publication. */
  revisionCurrent: boolean;
  totalPoints: number | null;
  correction: string | null;
  gradeScale: number | null;
  quizMode: string | null;
  presentationMode: string | null;
  navigation: string | null;
  levelKind: string | null;
  questions: MarketplacePreviewQuestion[] | null;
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

/**
 * Causes the engine names in the `reason` of a refused publication (409), the values of
 * `MarketplacePublicationException.Reason` in 2026-P4-BE/tpi-engine-challenge#240. Each one has
 * its text under `teacherCatalog.sharing.refusals`, which `sharing-refusals.spec.ts` checks in
 * both dictionaries; a cause the engine adds later keeps the general text until it is listed here.
 */
export const SHARING_REFUSALS = [
  'practical',
  'archived',
  'incomplete',
  'no_content',
  'unconfirmed',
] as const;

/** One cause of a refused publication. */
export type SharingRefusal = (typeof SHARING_REFUSALS)[number];

/** Whether the engine's `reason` is a cause the catalog can explain. */
export function isSharingRefusal(reason: string | null | undefined): reason is SharingRefusal {
  return (SHARING_REFUSALS as readonly string[]).includes(reason ?? '');
}
