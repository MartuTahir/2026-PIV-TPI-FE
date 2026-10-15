import { SettingsContext } from '../types/challenge-settings';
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

/** Why a due date blocks creating or saving, as a `challengeForm.validation` key. */
export type DueDateProblem = '' | 'deadlineRequired' | 'deadlinePast';

/**
 * Mirrors the engine rule for creation and edits (G09-HU33): the due date is required, and a new
 * or moved one must lie after `now`. Keeping the loaded deadline is fine even after it passed; on
 * creation there is none (`loaded` is null). The browser reads a `datetime-local` value as local
 * time.
 */
export function dueDateProblem(
  input: string,
  loaded: string | null | undefined,
  now: number = Date.now(),
): DueDateProblem {
  if (!input) {
    return 'deadlineRequired';
  }
  if (input === toDateTimeLocal(loaded)) {
    return '';
  }
  const time = new Date(input).getTime();
  return Number.isNaN(time) || time <= now ? 'deadlinePast' : '';
}

/** Why an opening date blocks creating or saving, as a `challengeForm.validation` key. */
export type OpensAtProblem = '' | 'opensAfterDeadline';

/**
 * Mirrors the engine rule: the opening date, when there is one, comes before the deadline. A past
 * opening date is not an error; the engine treats it as "opens when published".
 */
export function opensAtProblem(opens: string, deadline: string): OpensAtProblem {
  if (!opens || !deadline) {
    return '';
  }
  const start = new Date(opens).getTime();
  const end = new Date(deadline).getTime();
  return Number.isNaN(start) || Number.isNaN(end) || start < end ? '' : 'opensAfterDeadline';
}

/** Whether an opening date, as the engine sent it, still lies ahead of `now`. */
export function isFutureOpening(
  opensAt: string | null | undefined,
  now: number = Date.now(),
): boolean {
  if (!opensAt) {
    return false;
  }
  const time = new Date(opensAt).getTime();
  return !Number.isNaN(time) && time > now;
}

/**
 * Due date sent on an edit: the loaded value itself while the input still shows it, so seconds
 * the input cannot display are not reported to the engine as a moved deadline.
 */
export function dueDateToSend(input: string, loaded: string | null | undefined): string | null {
  if (!input) {
    return null;
  }
  return loaded && input === toDateTimeLocal(loaded) ? loaded : input;
}

/**
 * Opening date sent on an edit: the loaded value itself while the input still shows it, so the
 * seconds the input cannot display are not reported as a change. Empty clears it.
 */
export function opensAtToSend(input: string, loaded: string | null | undefined): string | null {
  if (!input) {
    return null;
  }
  return loaded && input === toDateTimeLocal(loaded) ? loaded : input;
}

/** Whole number held by a text field, or null while it holds anything else. */
export function wholeNumberOrNull(raw: string): number | null {
  const text = raw.trim();
  return /^\d+$/.test(text) ? Number(text) : null;
}

/** What the advanced settings need to know of the basic fields, as they hold it right now. */
export function settingsContext(
  retries: string,
  approvalThreshold: string,
  mandatory: boolean,
): SettingsContext {
  return {
    retries: wholeNumberOrNull(retries),
    approvalThreshold: wholeNumberOrNull(approvalThreshold),
    mandatory,
  };
}
