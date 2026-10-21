import { Router, UrlTree } from '@angular/router';

/** Removes the active organization segment before comparing a scoped route with feature paths. */
export function stripOrganizationRoutePrefix(url: string): string {
  const path = url.split(/[?#]/, 1)[0] ?? '/';
  return path.replace(/^\/o\/[^/]+(?=\/|$)/, '') || '/';
}

/** Builds a same-organization login redirect while retaining the full original URL. */
export function organizationLoginTree(
  router: Router,
  currentUrl: string,
  slug: string | null,
  reason?: string,
): UrlTree {
  const parsed = router.parseUrl(currentUrl);
  const returnUrl = currentUrl || '/';
  if (currentUrl.startsWith('/platform')) {
    return router.createUrlTree(['/platform/login'], {
      queryParams: { ...parsed.queryParams, ...(reason ? { reason } : {}), returnUrl },
      fragment: parsed.fragment ?? undefined,
    });
  }
  if (!slug) {
    return router.createUrlTree(['/login'], {
      queryParams: { ...parsed.queryParams, ...(reason ? { reason } : {}) },
      fragment: parsed.fragment ?? undefined,
    });
  }
  return router.createUrlTree(['/o', slug, 'login'], {
    queryParams: { ...parsed.queryParams, ...(reason ? { reason } : {}), returnUrl },
    fragment: parsed.fragment ?? undefined,
  });
}
