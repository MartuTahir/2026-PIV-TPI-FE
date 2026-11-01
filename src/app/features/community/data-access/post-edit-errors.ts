import { ApiError } from '../../../core/models/problem-details.model';

/**
 * Dictionary key of the message for a failed post edit (PATCH of a post). The backend answers a
 * read-only community and an expired edit window with 409, so both are told apart from a lock
 * before the generic conflict.
 */
export function postEditErrorKey(error: unknown): string {
  if (error instanceof ApiError) {
    const slug = error.slug ?? (error.problem.type ?? '').split('/').pop() ?? '';
    if (slug === 'validation' || slug === 'validation-failed' || error.problem.status === 422) {
      return 'community.thread.edit.errors.validationFailed';
    }
    if (slug === 'community-read-only') return 'community.thread.errors.readOnly';
    if (slug === 'edit-window-expired') return 'community.thread.errors.editWindowExpired';
    if (slug === 'conflict' || error.problem.status === 409) {
      return 'community.thread.errors.locked';
    }
    if (slug === 'access-denied' || error.problem.status === 403) {
      return 'community.thread.errors.accessDenied';
    }
  }
  return 'community.thread.edit.error';
}
