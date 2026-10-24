import {
  HttpContextToken,
  HttpErrorResponse,
  HttpEvent,
  HttpInterceptorFn,
  HttpRequest,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { Router, UrlTree } from '@angular/router';
import { Observable, catchError, switchMap, throwError, timer } from 'rxjs';

import { isPlatformNamespace, gateReturnUrl } from '../auth/auth-navigation.util';
import { I18nPort } from '../i18n';
import {
  ApiError,
  ErrorTypeSlug,
  problemSlug,
  toProblemDetails,
  resolveErrorMessage,
} from '../models/problem-details.model';
import { ToastService } from '../services/toast.service';
import { TokenStoreService } from '../services/token-store.service';
import { AuthService } from '../auth/auth.service';
import { announceGate } from '../guards/gates.guard';
import { organizationLoginTree } from '../organization/organization-route.util';
import { SILENT_AUTH_CHECK, SKIP_ERROR_TOAST } from './auth-context.tokens';

export { SILENT_AUTH_CHECK, SKIP_ERROR_TOAST } from './auth-context.tokens';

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

/**
 * Methods a 503 may resend on its own. A write (POST, PATCH, DELETE, PUT) may already have been
 * applied behind a Gateway timeout, so resending it could repeat it: its caller decides instead.
 */
const RETRYABLE_METHODS: ReadonlySet<string> = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Marks the requests of the session check made at app boot (AuthService.restoreSession). A 401
 * there is the expected answer for a visitor with no session, so the logging interceptor keeps it
 * out of the error stream. Narrower than SILENT_AUTH_CHECK on purpose: the scheduled background
 * refresh is also silent, but a 401 there means a session was lost and must stay an error.
 */
export const BOOT_SESSION_CHECK = new HttpContextToken<boolean>(() => false);

/** HTTP status behind a failed request, whether it is a raw response or the ApiError we throw. */
export function httpStatusOf(error: unknown): number | null {
  if (error instanceof ApiError) return error.problem.status;
  if (error instanceof HttpErrorResponse) return error.status;
  return null;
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

  const currentUrl = (): string => {
    const routerUrl = router.url;
    if (routerUrl && routerUrl !== '/') return routerUrl;
    if (typeof location === 'undefined') return routerUrl || '/';
    return `${location.pathname}${location.search}${location.hash}`;
  };

  const activeOrganizationSlug = (): string | null => {
    const routeSlug = organizationSlugFromPath(currentUrl());
    if (routeSlug) return routeSlug;
    const sessionSlug =
      typeof tokenStore.organizationSlug === 'function' ? tokenStore.organizationSlug() : null;
    if (sessionSlug) return sessionSlug;
    // A 401 that arrives after another one already cleared the session.
    return typeof tokenStore.rememberedOrganizationSlug === 'function'
      ? tokenStore.rememberedOrganizationSlug()
      : null;
  };

  const gateTree = (segment: string): UrlTree => {
    const url = currentUrl();
    const parsed = router.parseUrl(url);
    const slug = activeOrganizationSlug();
    const base = isPlatformNamespace(router)
      ? ['/platform', segment]
      : slug
        ? ['/o', slug, segment]
        : [segment];
    const returnUrl = gateReturnUrl(url);
    return router.createUrlTree(base, {
      queryParams: { ...parsed.queryParams, ...(returnUrl ? { returnUrl } : {}) },
      fragment: parsed.fragment ?? undefined,
    });
  };

  const handleHttpError = (
    error: unknown,
    currentReq: HttpRequest<unknown>,
  ): Observable<HttpEvent<unknown>> => {
    const problem = error instanceof HttpErrorResponse ? toProblemDetails(error.error) : null;
    if (!(error instanceof HttpErrorResponse) || !problem) {
      return throwError(() => error);
    }
    const slug = problemSlug(problem);
    const apiError = new ApiError(problem, slug, resolveErrorMessage(i18n, problem, slug));

    switch (slug) {
      case 'session-closed':
      case 'session-superseded':
      case 'not-authenticated': {
        const url = currentUrl();
        const organizationSlug = activeOrganizationSlug();
        const loginTree = organizationLoginTree(router, url, organizationSlug, slug);
        // clearLocalSession and NOT tokenStore.clear(): the silent-refresh
        // timer lives in AuthService and would keep firing POST /refresh
        // with dead tokens. Each of its 401s re-emits SESSION_CLEARED over
        // BroadcastChannel and knocks down the other tabs — even the one
        // holding the live session — until cookies are wiped by hand.
        // When SILENT_AUTH_CHECK is set (e.g. restoreSession on startup),
        // skip clearing and broadcast so we don't kick other tabs to /login.
        if (!currentReq.context.get(SILENT_AUTH_CHECK)) {
          authService.clearLocalSession();
          if (!isLoginPath(url)) void router.navigateByUrl(loginTree);
        }
        return throwError(() => apiError);
      }

      case 'pending-account':
        if (!router.url.endsWith('/account-pending')) {
          announceGate('/account-pending', toast, i18n);
          void router.navigateByUrl(
            activeOrganizationSlug() || isPlatformNamespace(router)
              ? gateTree('account-pending')
              : '/account-pending',
          );
        }
        return throwError(() => apiError);

      case 'password-change-required':
        if (!router.url.endsWith('/change-password')) {
          announceGate('/change-password', toast, i18n);
          void router.navigateByUrl(
            activeOrganizationSlug() || isPlatformNamespace(router)
              ? gateTree('change-password')
              : '/change-password',
          );
        }
        return throwError(() => apiError);

      case 'onboarding-pending': {
        // The OAuth callback finishes linking and decides where to navigate itself.
        const currentPath = router.url.split(/[?#]/, 1)[0] ?? '';
        if (
          !isPlatformNamespace(router) &&
          !currentPath.includes('/onboarding') &&
          !currentPath.endsWith('/vinculacion/callback')
        ) {
          announceGate('/onboarding', toast, i18n);
          void router.navigateByUrl(
            activeOrganizationSlug() || isPlatformNamespace(router)
              ? gateTree('onboarding')
              : '/onboarding',
          );
        }
        return throwError(() => apiError);
      }

      case 'terms-pending':
        // Scenario 6: the active version's enforcementDate crosses while the session is
        // already open — the next request just starts failing, with no event to wait for.
        // The claim is still `false` from the last /me, so gatesGuard would let Back or any
        // link leave /accept-terms and the next request would bounce the user right back.
        tokenStore.patchClaims({ termsReacceptanceRequired: true });
        if (!router.url.endsWith('/accept-terms')) {
          announceGate('/accept-terms', toast, i18n);
          void router.navigateByUrl(
            activeOrganizationSlug() || isPlatformNamespace(router)
              ? gateTree('accept-terms')
              : '/accept-terms',
          );
        }
        return throwError(() => apiError);

      case 'service-unavailable': {
        if (currentReq.context.get(RETRIED_503) || !RETRYABLE_METHODS.has(currentReq.method)) {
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

  return next(req).pipe(catchError((error: unknown) => handleHttpError(error, req)));
};

function organizationSlugFromPath(url: string): string | null {
  const path = url.split(/[?#]/, 1)[0] ?? '';
  const match = /^\/o\/([^/]+)(?:\/|$)/.exec(path);
  if (match?.[1]) return decodeSlug(match[1]);

  const query = url.split('?', 2)[1]?.split('#', 1)[0] ?? '';
  const returnUrl = new URLSearchParams(query).get('returnUrl');
  const returnPath = returnUrl?.split(/[?#]/, 1)[0] ?? '';
  const returnMatch = /^\/o\/([^/]+)(?:\/|$)/.exec(returnPath);
  return returnMatch?.[1] ? decodeSlug(returnMatch[1]) : null;
}

function decodeSlug(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

function isLoginPath(url: string): boolean {
  const path = url.split(/[?#]/, 1)[0] ?? '';
  return path.split('/').includes('login');
}
