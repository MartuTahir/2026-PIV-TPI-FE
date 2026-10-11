import { Challenge } from '../types/challenge-response';

/**
 * Determines whether the user can manage (edit, publish, content, remove) a challenge.
 * An administrator can manage all challenges; authors can manage their own challenges.
 */
export function canManageChallenge(
  item: Challenge,
  currentUserId: string | null,
  isAdmin: boolean,
): boolean {
  return isAdmin || (!!currentUserId && item.authorId === currentUserId);
}
