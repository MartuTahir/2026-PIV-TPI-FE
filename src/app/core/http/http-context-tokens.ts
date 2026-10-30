import { HttpContext, HttpContextToken } from '@angular/common/http';

/**
 * Attached to requests whose failure is already shown on the screen (such as the absence of
 * author names in the parameter history): the error still reaches the caller, but no
 * global toast is shown for it.
 */
export const SKIP_ERROR_TOAST = new HttpContextToken<boolean>(() => false);

/**
 * Context for a request whose failure the screen shows itself, so the global toast is skipped.
 * Pass it as `{ context: skipErrorToast() }`. A new context per call, because the interceptor
 * writes to it. Session redirects (401) still happen.
 */
export function skipErrorToast(context = new HttpContext()): HttpContext {
  return context.set(SKIP_ERROR_TOAST, true);
}
