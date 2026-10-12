import type { ApiResponse } from '../../../../core/models/api-response.model';
import type { Difficulty } from '../roadmap/roadmap.models';
import type { BackendChallengePoolItem } from './backend-challenge-pool.dto';
import type { ChallengePoolItem, ChallengePoolType } from './challenge-pool.models';

const KNOWN_TYPES: ReadonlySet<string> = new Set<ChallengePoolType>(['PRACTICAL', 'THEORETICAL']);
const KNOWN_DIFFICULTIES: ReadonlySet<string> = new Set<Difficulty>([
  'BASIC',
  'MEDIUM',
  'ADVANCED',
]);

/** Backend challenge type -> front one; an unknown value has no front equivalent. */
export function toChallengePoolType(raw: string | null | undefined): ChallengePoolType | undefined {
  const value = (raw ?? '').toUpperCase();
  return KNOWN_TYPES.has(value) ? (value as ChallengePoolType) : undefined;
}

/** Backend difficulty -> front one; an unknown value degrades to MEDIUM instead of breaking the list. */
export function toChallengeDifficulty(raw: string | null | undefined): Difficulty {
  const value = (raw ?? '').toUpperCase();
  return KNOWN_DIFFICULTIES.has(value) ? (value as Difficulty) : 'MEDIUM';
}

/**
 * `{ data: [...] }` envelope of `GET /courses/{courseId}/challenge-pool` -> front challenges.
 * An item without a challenge id, or with a type the front does not know, is dropped, so the
 * selector never offers something it cannot save.
 */
export function backendChallengePoolToItems(
  response: ApiResponse<BackendChallengePoolItem[]> | null,
): ChallengePoolItem[] {
  const items: ChallengePoolItem[] = [];
  // A 204 or an empty body reaches here as null: it is an empty catalog, not an error.
  for (const dto of response?.data ?? []) {
    const type = toChallengePoolType(dto.type);
    if (!dto.challengeId || !type) continue;
    items.push({
      challengeId: dto.challengeId,
      type,
      title: dto.title ?? '',
      difficulty: toChallengeDifficulty(dto.difficulty),
      authorId: dto.authorId ?? '',
    });
  }
  return items;
}
