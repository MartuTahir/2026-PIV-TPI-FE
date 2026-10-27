import type { ApiResponse } from '../../../../core/models/api-response.model';
import type { BackendChallengePoolItem } from './backend-challenge-pool.dto';
import type { ChallengePoolItem, ChallengePoolType } from './challenge-pool.models';

const KNOWN_TYPES: ReadonlySet<string> = new Set<ChallengePoolType>(['PRACTICAL', 'THEORETICAL']);

/** Backend challenge type -> front one; an unknown value has no front equivalent. */
export function toChallengePoolType(raw: string | null | undefined): ChallengePoolType | undefined {
  const value = (raw ?? '').toUpperCase();
  return KNOWN_TYPES.has(value) ? (value as ChallengePoolType) : undefined;
}

/** Backend difficulty -> the Motor value the challenge catalog reports. */
export function toChallengeDifficulty(raw: string | null | undefined): string {
  const value = (raw ?? '').trim().toUpperCase();
  return value || 'MEDIUM';
}

/**
 * Motor challenge difficulty -> PAR-01 key used by a roadmap node.
 * A custom Motor value is kept in lower case, so a future catalog can still name it.
 */
export function toNodeDifficulty(challengeDifficulty: string | null | undefined): string {
  const value = (challengeDifficulty ?? '').trim();
  if (value.toUpperCase() === 'BASIC') return 'easy';
  if (value.toUpperCase() === 'MEDIUM') return 'medium';
  if (value.toUpperCase() === 'ADVANCED') return 'hard';
  return value || 'medium';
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
