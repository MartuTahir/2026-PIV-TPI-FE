import { ApiError } from '../../../core/models/problem-details.model';

/** Fixed engine placeholders: they hide the real cause, so they never reach the user. */
const GENERIC_DETAILS = new Set([
  'The request is invalid.',
  'The request conflicts with the current resource state.',
  'You do not have permission for this operation.',
]);

/** Server detail carried by an error shape, when it adds information. */
function serverDetail(error: unknown): string {
  if (!error || typeof error !== 'object') {
    return '';
  }
  const body = (error as { error?: unknown }).error;
  if (!body || typeof body !== 'object') {
    return '';
  }
  const record = body as Record<string, unknown>;
  const detail = record['detail'] ?? record['message'];
  return typeof detail === 'string' && !GENERIC_DETAILS.has(detail) ? detail : '';
}

/**
 * Detail to show inline for a failed challenge request.
 *
 * The HTTP interceptor replaces problem responses with `ApiError`, so its
 * slug-based message wins; a raw response body is still read for failures that
 * never reached the interceptor.
 */
export function challengeErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError && error.message && !GENERIC_DETAILS.has(error.message)) {
    return error.message;
  }
  return serverDetail(error) || fallback;
}
