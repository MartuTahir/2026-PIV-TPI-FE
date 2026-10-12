import { Challenge } from '../types/challenge-response';

/** Longest description the backend accepts, shared by the create, detail and quick edit forms. */
export const CHALLENGE_DESCRIPTION_MAX = 500;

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

/**
 * Formats an ISO date string to a localized date-time representation (DD/MM/YYYY, HH:mm).
 * Returns the provided fallback when value is empty or invalid.
 */
export function formatChallengeDate(
  value: string | null | undefined,
  emptyFallback: string,
  unavailableFallback: string,
  lang: string,
): string {
  if (!value) return emptyFallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return unavailableFallback;
  return new Intl.DateTimeFormat(lang === 'es' ? 'es-AR' : 'en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
}

/** Badge tone for a challenge status, shared by the catalog table and side panel. */
export function challengeStatusTone(status: Challenge['status']): 'success' | 'neutral' {
  return status === 'PUBLISHED' ? 'success' : 'neutral';
}

/**
 * Cuts an ISO date down to the `YYYY-MM-DDTHH:mm` a `datetime-local` input expects.
 * Any zone suffix or seconds are dropped as-is, so a `Z`/offset value shows that zone's time;
 * convert to local once the backend contract fixes whether due dates carry a zone.
 */
export function toDateTimeLocal(value: string | null | undefined): string {
  return (value ?? '').slice(0, 16);
}
