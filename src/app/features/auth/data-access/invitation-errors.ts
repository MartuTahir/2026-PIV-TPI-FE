import { ApiError, ERROR_MESSAGES } from '../../../core/models/problem-details.model';

/** User-facing message for a failed invitation request, with a per-screen fallback. */
export function invitationErrorMessage(error: unknown, fallback: string): string {
  const slug = error instanceof ApiError ? error.slug : null;
  return (slug ? ERROR_MESSAGES[slug] : undefined) ?? fallback;
}

/** Errors that leave the invitation unusable, so its form must close. */
export function isFatalInvitationError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.slug === 'invalid-invitation' || error.slug === 'invitation-locked')
  );
}
