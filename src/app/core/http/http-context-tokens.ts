import { HttpContext, HttpContextToken, type HttpResourceRequest } from '@angular/common/http';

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

/**
 * The same resource request, with its failure left to the screen that shows it (the global toast
 * is skipped). For a request built elsewhere: a URL becomes `{ url, context }`, a request keeps its
 * own context and gains the skip, and `undefined` (no request yet) stays as it is.
 */
export function withSkipErrorToast(request: string | HttpResourceRequest): HttpResourceRequest;
export function withSkipErrorToast(
  request: string | HttpResourceRequest | undefined,
): HttpResourceRequest | undefined;
export function withSkipErrorToast(
  request: string | HttpResourceRequest | undefined,
): HttpResourceRequest | undefined {
  if (request === undefined) return undefined;
  if (typeof request === 'string') return { url: request, context: skipErrorToast() };
  return { ...request, context: skipErrorToast(request.context) };
}
