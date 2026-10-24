import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { I18nPort } from '../i18n';
import { organizationLoginTree } from '../organization/organization-route.util';
import { TokenStoreService } from '../services/token-store.service';
import { SessionNoticeService } from './session-notice.service';
import { ToastService } from '../services/toast.service';

export const authGuard: CanActivateFn = (route, state) => {
  const tokenStore = inject(TokenStoreService);
  const router = inject(Router);
  if (tokenStore.isAuthenticated()) return true;
  const slug = route.pathFromRoot
    ?.map(ancestor => ancestor.paramMap.get('slug'))
    .find((value): value is string => value !== null);
  const sessionSlug =
    typeof tokenStore.organizationSlug === 'function' ? tokenStore.organizationSlug() : null;
  // `reason` makes the login page explain why the visitor lands there (see REASON_KEYS). A session
  // lost at boot has its own reason, so the banner says what happened.
  const reason = inject(SessionNoticeService).lossReason() ?? 'not-authenticated';
  return organizationLoginTree(router, state.url, slug ?? sessionSlug ?? null, reason);
};

/** Routes root auth entry points into the matching organization or platform namespace. */
export const rootAuthNamespaceGuard: CanActivateFn = (_route, state) => {
  const router = inject(Router);
  const parsed = router.parseUrl(state.url);
  const segments = parsed.root.children['primary']?.segments.map(segment => segment.path) ?? [];
  if (segments[0] === 'o' || segments[0] === 'platform') return true;

  const returnUrl: unknown = parsed.queryParams['returnUrl'];
  const returnPath = typeof returnUrl === 'string' ? (returnUrl.split(/[?#]/, 1)[0] ?? '') : '';
  const match = /^\/o\/([^/]+)(?:\/|$)/.exec(returnPath);
  let organizationSlug: string | null = match?.[1] ?? null;
  if (organizationSlug) {
    try {
      organizationSlug = decodeURIComponent(organizationSlug);
    } catch {
      organizationSlug = null;
    }
  }

  return router.createUrlTree(
    organizationSlug ? ['/o', organizationSlug, ...segments] : ['/platform', ...segments],
    {
      queryParams: parsed.queryParams,
      fragment: parsed.fragment ?? undefined,
    },
  );
};

export const guestGuard: CanActivateFn = (route, state) => {
  const tokenStore = inject(TokenStoreService);
  const router = inject(Router);
  if (!tokenStore.isAuthenticated()) return true;
  // Only explain a redirect the person caused by navigating inside the app (a link, the back
  // button). On a first load there is no earlier navigation: it is someone opening the site, and
  // the root path reaches this guard through its redirect to /login.
  if (router.currentNavigation()?.previousNavigation) {
    // Optional: without the i18n layer, or while the dictionary loads (t() would answer with the
    // raw key), the toast is skipped and the redirect still happens.
    const i18n = inject(I18nPort, { optional: true });
    const key = 'auth.session.alreadySignedIn';
    if (i18n?.has(key)) inject(ToastService).info(i18n.t(key));
  }
  const parsed = router.parseUrl(state.url || router.url);
  const urlOptions = {
    queryParams: parsed.queryParams,
    fragment: parsed.fragment ?? undefined,
  };
  const organizationId =
    typeof tokenStore.organizationId === 'function' ? tokenStore.organizationId() : undefined;
  if (organizationId === null) return router.createUrlTree(['/platform'], urlOptions);

  const sessionSlug =
    typeof tokenStore.organizationSlug === 'function' ? tokenStore.organizationSlug() : null;
  const routeSlug = route.pathFromRoot
    ?.map(ancestor => ancestor.paramMap.get('slug'))
    .find((value): value is string => value !== null);
  const slug = sessionSlug ?? routeSlug;
  return slug
    ? router.createUrlTree(['/o', slug, 'dashboard'], urlOptions)
    : router.createUrlTree(['/dashboard'], urlOptions);
};

/** Keeps platform accounts in `/platform` and sends organization sessions to their own slug. */
export const platformGuard: CanActivateFn = (_route, state) => {
  const tokenStore = inject(TokenStoreService);
  const router = inject(Router);
  const parsed = router.parseUrl(state.url);
  if (!tokenStore.isAuthenticated()) return organizationLoginTree(router, state.url, null);

  const organizationSlug =
    typeof tokenStore.organizationSlug === 'function' ? tokenStore.organizationSlug() : null;
  if (organizationSlug) {
    return router.createUrlTree(['/o', organizationSlug, 'dashboard'], {
      queryParams: parsed.queryParams,
      fragment: parsed.fragment ?? undefined,
    });
  }
  const organizationId =
    typeof tokenStore.organizationId === 'function' ? tokenStore.organizationId() : undefined;
  return organizationId === null
    ? true
    : router.createUrlTree(['/platform/login'], {
        queryParams: { ...parsed.queryParams, reason: 'session-closed', returnUrl: state.url },
        fragment: parsed.fragment ?? undefined,
      });
};
