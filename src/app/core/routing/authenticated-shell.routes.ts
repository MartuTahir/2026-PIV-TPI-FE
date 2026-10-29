import { inject } from '@angular/core';
import { CanMatchFn, ResolveFn, Route, Router, UrlSegment } from '@angular/router';

import { Observable, map } from 'rxjs';

import { authGuard } from '../auth/auth.guard';
import { gatesGuard } from '../guards/gates.guard';
import { permissionGuard } from '../guards/permission.guard';
import { I18nPort } from '../i18n';
import { MainLayoutComponent } from '../layout/main-layout/main-layout.component';
import { organizationSessionGuard } from '../organization/organization-context.guard';
import { PermissionsService } from '../services/permissions.service';
import { TokenStoreService } from '../services/token-store.service';
import { onboardingGuard } from '../../features/onboarding/onboarding.guard';

/**
 * Tab title of a section whose pages have none of their own, named like its sidebar entry. It is
 * read again when the language changes (see `LocalizedTitleStrategy`).
 */
const sectionTitle =
  (item: 'dashboard' | 'courses' | 'ranking' | 'wallet' | 'marketplace'): ResolveFn<string> =>
  () =>
    inject(I18nPort).t(`navbar.items.${item}`);

/** Whether the requested URL is the focal organization Git screen, and nothing else under /admin. */
function isOrganizationGitIntegration(router: Router, segments: UrlSegment[]): boolean {
  const attempted = router.currentNavigation()?.finalUrl;
  const fromNavigation = attempted
    ? (
        router.parseUrl(router.serializeUrl(attempted)).root.children['primary']?.segments ?? []
      ).map(segment => segment.path)
    : [];
  const paths = fromNavigation.length > 0 ? fromNavigation : segments.map(segment => segment.path);
  const scoped = paths[0] === 'o' ? paths.slice(2) : paths;
  return scoped.length === 2 && scoped[0] === 'admin' && scoped[1] === 'git-integration';
}

/**
 * Entry to the Backoffice. The staff packs open it with `openBackoffice`; the organization Git
 * screen is the only exception, because its own permission (`backoffice.git.write`) does not come
 * with the users write code. Any other `/admin` path keeps the original gate.
 */
export const backofficeEntryGuard: CanMatchFn = (route, segments, currentSnapshot) => {
  const tokenStore = inject(TokenStoreService);
  if (!tokenStore.isAuthenticated()) return true;

  const permissions = inject(PermissionsService);
  const gitPath = isOrganizationGitIntegration(inject(Router), segments);
  const result = permissionGuard('openBackoffice')(route, segments, currentSnapshot);
  const gitOnly = (): boolean => permissions.can('manageOrganizationGit') && gitPath;

  if (result === true) return true;
  if (result instanceof Observable) {
    return result.pipe(map(allowed => (allowed === true || gitOnly() ? true : allowed)));
  }
  return gitOnly() ? true : result;
};

/** Shared authenticated feature tree for the legacy and organization URL namespaces. */
export const AUTHENTICATED_SHELL_ROUTE: Route = {
  path: '',
  component: MainLayoutComponent,
  canActivate: [authGuard, organizationSessionGuard],
  children: [
    {
      path: 'onboarding',
      canActivate: [onboardingGuard],
      loadChildren: () =>
        import('../../features/onboarding/onboarding.routes').then(m => m.ONBOARDING_ROUTES),
    },
    {
      // Legacy alias of `onboarding/github/callback`, kept because the GitHub
      // OAuth App and GITHUB_REDIRECT_URI (tpi-compose) still point here.
      // Same component, not a redirect: `code` and `state` are single-use.
      // Delete once both are switched, planned with the next OAuth key rotation.
      path: 'vinculacion/callback',
      loadComponent: () =>
        import('../../features/onboarding/pages/git-link-callback-page/git-link-callback-page.component').then(
          m => m.GitLinkCallbackPageComponent,
        ),
    },
    // Account-ready check. Onboarding and the GitHub return stay outside:
    // they are the screens this guard sends people to while setup is unfinished.
    {
      path: '',
      canActivate: [gatesGuard],
      children: [
        {
          path: 'profile',
          loadChildren: () =>
            import('../../features/profile/profile.routes').then(m => m.PROFILE_ROUTES),
        },
        {
          path: 'courses',
          title: sectionTitle('courses'),
          loadChildren: () =>
            import('../../features/courses/courses.routes').then(m => m.COURSES_ROUTES),
        },
        {
          path: 'challenges',
          loadChildren: () =>
            import('../../features/challenges/challenges.routes').then(m => m.CHALLENGES_ROUTES),
        },
        {
          path: 'attempts',
          loadChildren: () =>
            import('../../features/challenges/attempts.routes').then(m => m.ATTEMPTS_ROUTES),
        },
        {
          path: 'accounting',
          title: sectionTitle('wallet'),
          canMatch: [permissionGuard('viewOwnWallet')],
          loadChildren: () =>
            import('../../features/accounting/accounting.routes').then(m => m.ACCOUNTING_ROUTES),
        },
        {
          path: 'marketplace',
          title: sectionTitle('marketplace'),
          loadChildren: () =>
            import('../../features/marketplace/marketplace.routes').then(m => m.MARKETPLACE_ROUTES),
        },
        {
          path: 'roadmap',
          loadChildren: () =>
            import('../../features/roadmap/roadmap.routes').then(m => m.ROADMAP_ROUTES),
        },
        {
          path: 'ranking',
          title: sectionTitle('ranking'),
          loadChildren: () =>
            import('../../features/ranking/ranking.routes').then(m => m.RANKING_ROUTES),
        },
        {
          path: 'chat',
          loadChildren: () => import('../../features/chat/chat.routes').then(m => m.CHAT_ROUTES),
        },
        {
          path: 'notifications',
          loadChildren: () =>
            import('../../features/notifications/notifications.routes').then(
              m => m.NOTIFICATIONS_ROUTES,
            ),
        },
        // The pending surveys live under the courses; the old top-level path only forwards there.
        // The router rejects `canMatch` next to `redirectTo`, so the destination carries the guard.
        {
          path: 'surveys',
          pathMatch: 'full',
          redirectTo: 'courses/surveys',
        },
        {
          path: 'admin/ia-governance',
          canMatch: [permissionGuard('viewIaGovernanceAlerts')],
          loadChildren: () =>
            import('../../features/ia-governance/ia-governance.routes').then(
              m => m.IA_GOVERNANCE_ROUTES,
            ),
        },
        {
          path: 'admin',
          canMatch: [backofficeEntryGuard],
          loadChildren: () => import('../../features/admin/admin.routes').then(m => m.ADMIN_ROUTES),
        },
        {
          path: 'dashboard',
          title: sectionTitle('dashboard'),
          loadChildren: () =>
            import('../../features/dashboard/dashboard.routes').then(m => m.DASHBOARD_ROUTES),
        },
      ],
    },
  ],
};
