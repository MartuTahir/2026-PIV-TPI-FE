import { ApiError, hasAgreedMessage } from '../../../core/models/problem-details.model';

/**
 * User-facing message for a failed invitation request, with a per-screen fallback. The agreed
 * message comes already translated in the `ApiError` the interceptor builds.
 */
export function invitationErrorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError && hasAgreedMessage(error.slug) ? error.message : fallback;
}

/** Errors that leave the invitation unusable, so its form must close. */
export function isFatalInvitationError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.slug === 'invalid-invitation' || error.slug === 'invitation-locked')
  );
}
