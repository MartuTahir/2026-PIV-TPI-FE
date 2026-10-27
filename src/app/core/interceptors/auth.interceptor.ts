import {
  HttpContextToken,
  HttpErrorResponse,
  HttpEvent,
  HttpInterceptorFn,
  HttpRequest,
  HttpResponse,
} from '@angular/common/http';
import { DOCUMENT } from '@angular/common';
import { DestroyRef, inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, switchMap, tap, throwError, timer } from 'rxjs';
import { I18nPort } from '../i18n';
import {
  ApiError,
  ErrorTypeSlug,
  errorStatusMessageKey,
  ProblemDetails,
  problemSlug,
  toProblemDetails,
  resolveErrorMessage,
} from '../models/problem-details.model';
import { ToastService } from '../services/toast.service';
import { TokenStoreService } from '../services/token-store.service';
import { AuthService } from '../auth/auth.service';
import { announceGate } from '../guards/gates.guard';

/** Types the component itself is expected to show inline (form errors, countdowns). */
const INLINE_HANDLED: ReadonlySet<ErrorTypeSlug> = new Set([
  'validation',
  'whitelist-request-expired',
  'invalid-code',
  'invalid-credentials',
  'invalid-link',
  'duplicate-email',
  'already-registered',
  'already-registered-other-role',
  'last-admin',
  'invalid-transition',
  'too-many-attempts',
  'duplicate-legajo',
  'duplicate-roster-entry',
  'invalid-invitation',
  'invitation-locked',
  'course-unavailable',
  'access-denied',
  'invalid-audience',
  'route-not-found',
  'email-not-whitelisted',
  // Git provider linking: the providers list shows its own corner toast.
  'provider-not-supported',
  'invalid-link-state',
  'link-user-mismatch',
  'github-email-mismatch',
  'provider-already-linked',
  'provider-account-taken',
  'provider-not-linked',
  'provider-unavailable',
  'provider-invalid-identity',
  'secondary-email-taken',
  'institutional-email',
  'secondary-already-verified',
  'secondary-not-found',
  'pending-mismatch',
  'secondary-not-verified',
  // Trusted devices: the panel explains it and reloads its list.
  'trusted-device-not-found',
  // Google account: the screen that asked shows these (a toast, or the notice that asks first).
  'replacement-required',
  'google-unlink-required',
  'google-already-linked',
  'google-subject-taken',
  'invalid-google-credential',
  'google-not-linked',
  'google-email-unusable',
  'google-unavailable',
  // Profile photo upload: the profile explains these next to the photo.
  'invalid-avatar',
  'avatar-not-uploaded',
  'storage-unavailable',
  // Authenticator app: the profile card shows these inside its drawer or modal.
  // `invalid-password` is a 400 on purpose (not a 401), so it never closes the session.
  'invalid-password',
  'totp-already-active',
  'totp-not-active',
  'totp-setup-required',
  'totp-setup-conflict',
]);

const RETRIED_503 = new HttpContextToken<boolean>(() => false);

/** Used when the dictionary is not loaded yet; mirrors `errors.connection` of `es.json`. */
const CONNECTION_MESSAGE =
  'No pudimos comunicarnos con el servidor. Revisá tu conexión a internet y volvé a intentar en unos segundos.';

/** Least time between two connection toasts, so a flapping connection does not repeat it. */
export const CONNECTION_NOTICE_WINDOW_MS = 10_000;

/**
 * Decides when the connection toast is shown: once per outage, not once per failed request. A
 * dropped connection fails every request (and every poll keeps failing), so after the toast the
 * next one waits until the server answers again and the window has passed. While the page is
 * being left (reload, closing the tab) the requests the browser cuts are not an outage.
 * One per app, reset with the root injector.
 */
@Injectable({ providedIn: 'root' })
class ConnectionNoticeThrottle {
  private lastShownAt = Number.NEGATIVE_INFINITY;
  /** The outage was already told and no request has been answered since. */
  private told = false;
  private leaving = false;

  constructor() {
    const view = inject(DOCUMENT).defaultView;
    const onPageHide = (): void => {
      this.leaving = true;
    };
    // Back from the back/forward cache: the same page is in use again.
    const onPageShow = (): void => {
      this.leaving = false;
    };
    view?.addEventListener('pagehide', onPageHide);
    view?.addEventListener('pageshow', onPageShow);
    inject(DestroyRef).onDestroy(() => {
      view?.removeEventListener('pagehide', onPageHide);
      view?.removeEventListener('pageshow', onPageShow);
    });
  }

  /** True, and marks the outage as told, when the toast should be shown now. */
  take(): boolean {
    const now = Date.now();
    if (this.leaving || this.told || now - this.lastShownAt < CONNECTION_NOTICE_WINDOW_MS) {
      return false;
    }
    this.told = true;
    this.lastShownAt = now;
    return true;
  }

  /** The server answered (with data or with an error of its own): a later outage is a new one. */
  answered(): void {
    this.told = false;
  }
}

/**
 * Screens a person reaches before having a session, other than `/login` itself (which keeps its
 * own handling): the 2FA step, password recovery, activation and invitations.
 */
const SIGN_IN_FLOW_PATHS: readonly string[] = [
  '/verify-code',
  '/forgot-password',
  '/reset',
  '/resend-activation',
  '/activate',
  '/staff-invitation',
  '/invitation',
];

function onSignInFlowPage(url: string): boolean {
  const path = url.split(/[?#]/)[0];
  return SIGN_IN_FLOW_PATHS.some(base => path === base || path.startsWith(`${base}/`));
}

/** What the gateway answers, with its own HTML page, when the service behind it is down. */
const GATEWAY_FAILURES: ReadonlySet<number> = new Set([502, 503, 504]);

/**
 * A failure that brings no ProblemDetails and is not the user's doing: no response at all
 * (offline, timeout, CORS: status 0) or an HTML error page of the gateway (502, 503, 504).
 * Any other bare error is left to the screen, which already says what failed.
 */
function isUnreachable(error: HttpErrorResponse): boolean {
  return error.status === 0 || GATEWAY_FAILURES.has(error.status);
}

/**
 * For the session check on app boot (AuthService.restoreSession): an
 * anonymous visitor on a public page (login, activation via link) also fires
 * that GET /me, and a 401 there is expected, not a lost-session event.
 * Without this flag, the case below would redirect to /login over the public
 * route the person actually meant to open.
 */
export const SILENT_AUTH_CHECK = new HttpContextToken<boolean>(() => false);

/**
 * Marks the requests of the session check made at app boot (AuthService.restoreSession). A 401
 * there is the expected answer for a visitor with no session, so the logging interceptor keeps it
 * out of the error stream. Narrower than SILENT_AUTH_CHECK on purpose: the scheduled background
 * refresh is also silent, but a 401 there means a session was lost and must stay an error.
 */
export const BOOT_SESSION_CHECK = new HttpContextToken<boolean>(() => false);

/** Kept here for the callers that already import it; new code imports it from the model. */
export { httpStatusOf } from '../models/problem-details.model';

/**
 * For optional lookups whose failure the screen already absorbs (for example, resolving
 * author names in the parameter history): the error still reaches the caller, but no
 * global toast is shown for it.
 */
import { SKIP_ERROR_TOAST, skipErrorToast } from '../http/http-context-tokens';
export { SKIP_ERROR_TOAST, skipErrorToast };

/**
 * A text response (`responseType: 'text'`, e.g. the SSE chat) carries its problem+json as a raw
 * string, so the contract reader cannot see its fields: parse it before deciding what failed.
 *
 * @param body the error body as the transport delivered it
 * @returns the body as an object when it is a JSON string, otherwise the same value
 */
function readProblemBody(body: unknown): unknown {
  if (typeof body !== 'string' || !body.trimStart().startsWith('{')) {
    return body;
  }
  try {
    return JSON.parse(body);
  } catch {
    return body;
  }
}

/**
 * Opts one request out of the automatic `service-unavailable` retry. The retry
 * re-sends the same request after `Retry-After`, which is safe for reads and
 * idempotent writes but not for a non-idempotent decision: a lost response is an
 * uncertain state the caller must present, never a silent second POST.
 */
export const SKIP_SERVICE_UNAVAILABLE_RETRY = new HttpContextToken<boolean>(() => false);

/**
 * Keeps `Retry-After` available to the authoring flows that read it (the silent
 * polling GET and the opted-out decision) even though the interceptor replaces
 * the raw `HttpErrorResponse` with an `ApiError`. Scoped to those contexts so the
 * global error shape and retry policy stay unchanged.
 */
function withRetryAfterHeader(
  problem: ProblemDetails,
  rawRetryAfter: string | null,
  request: HttpRequest<unknown>,
): ProblemDetails {
  if (
    rawRetryAfter === null ||
    (!request.context.get(SKIP_ERROR_TOAST) && !request.context.get(SKIP_SERVICE_UNAVAILABLE_RETRY))
  ) {
    return problem;
  }
  const numeric = Number(rawRetryAfter);
  // Retry-After may be delta-seconds or an HTTP-date; round the date up so a
  // valid server delay is never shortened by the caller's backoff.
  const delayMs = Number.isFinite(numeric)
    ? numeric * 1000
    : Date.parse(rawRetryAfter) - Date.now();
  if (!Number.isFinite(delayMs) || delayMs < 0) return problem;
  const headerSeconds = Math.ceil(delayMs / 1000);
  return {
    ...problem,
    // A shorter body extension must not cut a valid header delay.
    retryAfterSeconds:
      problem.retryAfterSeconds === undefined
        ? headerSeconds
        : Math.max(problem.retryAfterSeconds, headerSeconds),
  };
}

/**
 * Branches on the ProblemDetails slug (its `type`, or its `code` when the body has no usable
 * `type`; see `problemSlug`), never on the HTTP status alone —
 * see HANDOFF-frontend.md §0/§1. A 401 always means "go to /login"; a 403
 * means one of three independent gates (account/password/onboarding).
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const tokenStore = inject(TokenStoreService);
  const router = inject(Router);
  const toast = inject(ToastService);
  // Optional: without the i18n layer the agreed messages stay in Spanish.
  const i18n = inject(I18nPort, { optional: true });
  const connectionNotice = inject(ConnectionNoticeThrottle);

  /** The toast of a request that got no answer the app can read; the error still reaches the caller. */
  const noticeUnreachable = (error: HttpErrorResponse, currentReq: HttpRequest<unknown>): void => {
    if (
      !isUnreachable(error) ||
      currentReq.context.get(SKIP_ERROR_TOAST) ||
      currentReq.context.get(SILENT_AUTH_CHECK) ||
      !connectionNotice.take()
    ) {
      return;
    }
    // `errors.connection`, not `errors.byStatus.0`: some screens read a missing status as 0.
    const key = error.status === 0 ? 'errors.connection' : errorStatusMessageKey(error.status);
    toast.error(i18n?.has(key) ? i18n.t(key) : CONNECTION_MESSAGE);
  };

  const handleHttpError = (
    error: unknown,
    currentReq: HttpRequest<unknown>,
  ): Observable<HttpEvent<unknown>> => {
    if (!(error instanceof HttpErrorResponse)) {
      return throwError(() => error);
    }
    if (!isUnreachable(error)) connectionNotice.answered();
    const problem = toProblemDetails(readProblemBody(error.error));
    if (!problem) {
      noticeUnreachable(error, currentReq);
      return throwError(() => error);
    }
    const slug = problemSlug(problem);
    const apiError = new ApiError(
      withRetryAfterHeader(problem, error.headers.get('Retry-After'), currentReq),
      slug,
      resolveErrorMessage(i18n, problem, slug),
    );

    switch (slug) {
      case 'session-closed':
      case 'session-superseded':
      case 'not-authenticated': {
        // clearLocalSession and NOT tokenStore.clear(): the silent-refresh
        // timer lives in AuthService and would keep firing POST /refresh
        // with dead tokens. Each of its 401s re-emits SESSION_CLEARED over
        // BroadcastChannel and knocks down the other tabs — even the one
        // holding the live session — until cookies are wiped by hand.
        // When SILENT_AUTH_CHECK is set (e.g. restoreSession on startup),
        // skip clearing and broadcast so we don't kick other tabs to /login.
        // A 401 on a screen of the sign-in flow (2FA, password recovery, invitations) is a
        // leftover call of a session that is already gone: it must not tear the flow down.
        if (!currentReq.context.get(SILENT_AUTH_CHECK) && !onSignInFlowPage(router.url)) {
          authService.clearLocalSession();
          if (!router.url.startsWith('/login')) {
            void router.navigate(['/login'], { queryParams: { reason: slug } });
          }
        }
        return throwError(() => apiError);
      }

      case 'pending-account':
        if (router.url !== '/account-pending') {
          announceGate('/account-pending', toast, i18n);
          void router.navigateByUrl('/account-pending');
        }
        return throwError(() => apiError);

      case 'password-change-required':
        if (router.url !== '/change-password') {
          announceGate('/change-password', toast, i18n);
          void router.navigateByUrl('/change-password');
        }
        return throwError(() => apiError);

      case 'onboarding-pending': {
        // The OAuth callback finishes linking and decides where to navigate itself. At boot the
        // router has not resolved the URL yet (router.url is '/') while the shell's first calls
        // already fail with this slug, so the browser location is the reliable signal there.
        const onLinkCallback =
          router.url.startsWith('/vinculacion/callback') ||
          window.location.pathname.startsWith('/vinculacion/callback') ||
          window.location.pathname.startsWith('/onboarding/github/callback');
        // The terms come before the onboarding (DEC-T01): a background call refused by the gateway
        // while the terms are on screen must not take the person away from them.
        if (
          !router.url.startsWith('/onboarding') &&
          router.url !== '/accept-terms' &&
          // Still signing in: the claims of the account are not loaded yet, so it is not known
          // whether the terms or the onboarding come first. The sign-in screen goes on to the
          // dashboard when it finishes, and gatesGuard decides there with the claims in hand.
          !router.url.startsWith('/login') &&
          !onSignInFlowPage(router.url) &&
          !onLinkCallback
        ) {
          // The gateway refuses everything while the onboarding is open, terms included, so the
          // first refused call of an account that also owes the terms lands here: send it to the
          // terms, which come first, not to the onboarding.
          const target = tokenStore.termsReacceptanceRequired() ? '/accept-terms' : '/onboarding';
          announceGate(target, toast, i18n);
          void router.navigateByUrl(target);
        }
        return throwError(() => apiError);
      }

      case 'terms-pending':
        // Scenario 6: the active version's enforcementDate crosses while the session is
        // already open — the next request just starts failing, with no event to wait for.
        // The claim is still `false` from the last /me, so gatesGuard would let Back or any
        // link leave /accept-terms and the next request would bounce the user right back.
        tokenStore.patchClaims({ termsReacceptanceRequired: true });
        if (router.url !== '/accept-terms') {
          announceGate('/accept-terms', toast, i18n);
          void router.navigateByUrl('/accept-terms');
        }
        return throwError(() => apiError);

      case 'service-unavailable': {
        if (currentReq.context.get(SKIP_SERVICE_UNAVAILABLE_RETRY)) {
          if (!currentReq.context.get(SKIP_ERROR_TOAST)) {
            toast.error(apiError.message);
          }
          return throwError(() => apiError);
        }
        if (currentReq.context.get(RETRIED_503)) {
          if (!currentReq.context.get(SKIP_ERROR_TOAST)) {
            toast.error(apiError.message);
          }
          return throwError(() => apiError);
        }
        const rawRetry = error.headers.get('Retry-After');
        const retryAfterSeconds =
          rawRetry !== null && !isNaN(Number(rawRetry)) ? Math.max(0, Number(rawRetry)) : 1;
        const retryReq = currentReq.clone({ context: currentReq.context.set(RETRIED_503, true) });
        return timer(retryAfterSeconds * 1000).pipe(
          switchMap(() =>
            next(retryReq).pipe(
              catchError((retryErr: unknown) => handleHttpError(retryErr, retryReq)),
            ),
          ),
        );
      }

      default:
        if (!(slug && INLINE_HANDLED.has(slug)) && !currentReq.context.get(SKIP_ERROR_TOAST)) {
          toast.error(apiError.message);
        }
        return throwError(() => apiError);
    }
  };

  return next(req).pipe(
    tap(event => {
      if (event instanceof HttpResponse) connectionNotice.answered();
    }),
    catchError((error: unknown) => handleHttpError(error, req)),
  );
};
