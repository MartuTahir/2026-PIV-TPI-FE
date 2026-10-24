/**
 * Whether a failed read happened because the session is gone or not allowed (401/403), as opposed
 * to a connection or server problem: the screen tells the person to sign in again instead of
 * asking them to check their connection. Only the status is read, by shape, like the adapters do.
 * @param error error received from the port
 */
export function isSessionFailure(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('status' in error)) return false;
  return error.status === 401 || error.status === 403;
}
