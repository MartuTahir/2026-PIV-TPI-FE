import { inject } from '@angular/core';
import { CanMatchFn, ResolveFn, Route, UrlSegment } from '@angular/router';

import { Observable, defaultIfEmpty, map } from 'rxjs';

import { authGuard } from '../auth/auth.guard';
import { gatesGuard } from '../guards/gates.guard';
import { hiddenPermissionGuard, permissionGuard } from '../guards/permission.guard';
import { I18nPort } from '../i18n';
import { MainLayoutComponent } from '../layout/main-layout/main-layout.component';
import { organizationSessionGuard } from '../organization/organization-context.guard';
import { PermissionsService } from '../services/permissions.service';
import { TokenStoreService } from '../services/token-store.service';
import { UserCapabilitiesService } from '../services/user-capabilities.service';
import { onboardingGuard } from '../../features/onboarding/onboarding.guard';
import { withI18n } from '../i18n/with-i18n';

/**
 * Tab title of a section whose pages have none of their own, named like its sidebar entry. It is
 * read again when the language changes (see `LocalizedTitleStrategy`).
 */
const sectionTitle =
  (
    item:
      | 'dashboard'
      | 'courses'
      | 'ranking'
      | 'wallet'
      | 'marketplace'
      | 'challenges'
      | 'chat'
      | 'notifications'
      | 'admin',
  ): ResolveFn<string> =>
  () =>
    inject(I18nPort).t(`navbar.items.${item}`);

/** Whether the matched route is exactly `/admin/settings`, and nothing else under /admin. */
function isSystemSettings(segments: readonly UrlSegment[]): boolean {
  return segments.length === 2 && segments[0].path === 'admin' && segments[1].path === 'settings';
}

/**
 * Entry to the Backoffice. The staff packs open it with `openBackoffice`; the settings screen is
 * the only exception, because the organization Git grant (`backoffice.git.write`) opens it
 * without the users write code. Any other `/admin` path keeps the original gate. A denial does not
 * match, so the shell's wildcard answers with the 404 instead of revealing the Backoffice.
 */
export const backofficeEntryGuard: CanMatchFn = (route, segments, currentSnapshot) => {
  const tokenStore = inject(TokenStoreService);
  if (!tokenStore.isAuthenticated()) return true;

  const permissions = inject(PermissionsService);
  const settingsPath = isSystemSettings(segments);
  const result = hiddenPermissionGuard('openBackoffice')(route, segments, currentSnapshot);
  const settingsOnly = (): boolean => permissions.can('openSystemSettings') && settingsPath;

  if (result === true) return true;
  if (result instanceof Observable) {
    return result.pipe(map(allowed => (allowed === true || settingsOnly() ? true : allowed)));
  }
  return settingsOnly() ? true : result;
};

/**
 * The teacher panel outside the Backoffice: matches `/admin/reports/teacher` only for an account
 * that cannot open the Backoffice (a PROFESSOR). The Backoffice staff fails it and goes on to
 * `admin`, so it keeps the panel inside its shell, with its sections and the platform view. It
 * waits for the permission snapshot like `permissionGuard`, so a staff account is never sent here
 * by a role fallback; the children decide whether the panel itself may open.
 */
export const teacherPanelOutsideBackofficeGuard: CanMatchFn = () => {
  const tokenStore = inject(TokenStoreService);
  if (!tokenStore.isAuthenticated()) return false;

  const permissions = inject(PermissionsService);
  const capabilities = inject(UserCapabilitiesService);
  const outside = (): boolean => !permissions.can('openBackoffice');
  if (capabilities.state() !== 'loading') return outside();
  return capabilities.ensureLoaded().pipe(defaultIfEmpty('error' as const), map(outside));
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
      loadChildren: withI18n([], () =>
        import('../../features/onboarding/onboarding.routes').then(m => m.ONBOARDING_ROUTES),
      ),
    },
    {
      // Legacy alias of `onboarding/github/callback`, kept because the GitHub
      // OAuth App and GITHUB_REDIRECT_URI (tpi-compose) still point here.
      // Same component, not a redirect: `code` and `state` are single-use.
      // Delete once both are switched, planned with the next OAuth key rotation.
      path: 'vinculacion/callback',
      loadComponent: withI18n([], () =>
        import('../../features/onboarding/pages/git-link-callback-page/git-link-callback-page.component').then(
          m => m.GitLinkCallbackPageComponent,
        ),
      ),
    },
    // Account-ready check. Onboarding and the GitHub return stay outside:
    // they are the screens this guard sends people to while setup is unfinished.
    {
      path: '',
      canActivate: [gatesGuard],
      children: [
        {
          path: 'help',
          loadChildren: withI18n(['admin', 'challenge-create', 'courses'], () =>
            import('../../features/help/help.routes').then(m => m.HELP_ROUTES),
          ),
        },
        {
          path: 'profile',
          data: { preload: true },
          loadChildren: withI18n(['admin', 'courses'], () =>
            import('../../features/profile/profile.routes').then(m => m.PROFILE_ROUTES),
          ),
        },
        {
          // "Términos y condiciones" of the sidebar footer: a placeholder page until legal lands.
          path: 'terms',
          title: () => inject(I18nPort).t('navbar.sidebar.terms'),
          data: { preload: true },
          loadComponent: withI18n([], () =>
            import('../ui/terms-page/terms-page.component').then(m => m.TermsPageComponent),
          ),
        },
        {
          path: 'courses',
          title: sectionTitle('courses'),
          data: { preload: true },
          loadChildren: withI18n(
            [
              'admin',
              'attempt-launch',
              'badges',
              'challenge-create',
              'challenge-form',
              'challenge-node-create',
              'challenges-misc',
              'courses',
              'courses-misc',
              'dashboards',
              'entity-editor',
              'graph-editor',
              'manual-correction',
              'marketplace',
              'my-quiz',
              'requirements-picker',
              'roadmap-misc',
              'rubric-authoring',
              'theoretical',
              'theory-bank',
              'theory-bank-ui',
              'theory-form',
            ],
            () => import('../../features/courses/courses.routes').then(m => m.COURSES_ROUTES),
          ),
        },
        {
          path: 'challenges',
          // The tab names the section on the pages without a title of their own; the crumb stays
          // the sidebar entry (`breadcrumbHidden`). The same for attempts, chat, notifications, admin.
          title: sectionTitle('challenges'),
          data: { breadcrumbHidden: true },
          loadChildren: withI18n(
            [
              'challenge-create',
              'challenge-form',
              'challenges-misc',
              'courses',
              'practical-authoring-v2',
              'roadmap-misc',
              'rubric-authoring',
              'theory-bank',
              'theory-bank-ui',
            ],
            () =>
              import('../../features/challenges/challenges.routes').then(m => m.CHALLENGES_ROUTES),
          ),
        },
        {
          path: 'attempts',
          title: sectionTitle('challenges'),
          data: { breadcrumbHidden: true },
          loadChildren: withI18n(
            [
              'challenges-misc',
              'courses',
              'evidence-panel',
              'practical-review',
              'roadmap-misc',
              'rubric-authoring',
              'sql-attempt',
            ],
            () => import('../../features/challenges/attempts.routes').then(m => m.ATTEMPTS_ROUTES),
          ),
        },
        {
          path: 'accounting',
          title: sectionTitle('wallet'),
          // The sidebar item (Billetera) and the page's own section name the trail.
          data: { breadcrumbHidden: true },
          canMatch: [permissionGuard('viewOwnWallet')],
          loadChildren: withI18n([], () =>
            import('../../features/accounting/accounting.routes').then(m => m.ACCOUNTING_ROUTES),
          ),
        },
        {
          path: 'marketplace',
          title: sectionTitle('marketplace'),
          loadChildren: withI18n(['courses', 'marketplace'], () =>
            import('../../features/marketplace/marketplace.routes').then(m => m.MARKETPLACE_ROUTES),
          ),
        },
        {
          path: 'roadmap',
          loadChildren: withI18n(
            [
              'badges',
              'challenges-misc',
              'courses',
              'courses-misc',
              'graph-editor',
              'marketplace',
              'requirements-picker',
              'roadmap-misc',
            ],
            () => import('../../features/roadmap/roadmap.routes').then(m => m.ROADMAP_ROUTES),
          ),
        },
        {
          path: 'ranking',
          title: sectionTitle('ranking'),
          data: { preload: true },
          loadChildren: withI18n(['badges', 'courses', 'graph-editor', 'roadmap-misc'], () =>
            import('../../features/ranking/ranking.routes').then(m => m.RANKING_ROUTES),
          ),
        },
        {
          path: 'chat',
          title: sectionTitle('chat'),
          data: { breadcrumbHidden: true },
          loadChildren: withI18n([], () =>
            import('../../features/chat/chat.routes').then(m => m.CHAT_ROUTES),
          ),
        },
        {
          path: 'notifications',
          title: sectionTitle('notifications'),
          data: { breadcrumbHidden: true },
          loadChildren: withI18n([], () =>
            import('../../features/notifications/notifications.routes').then(
              m => m.NOTIFICATIONS_ROUTES,
            ),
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
          canMatch: [hiddenPermissionGuard('viewIaGovernanceAlerts')],
          loadChildren: withI18n(['admin'], () =>
            import('../../features/ia-governance/ia-governance.routes').then(
              m => m.IA_GOVERNANCE_ROUTES,
            ),
          ),
        },
        // The teacher panel of a PROFESSOR: the same URL as the Backoffice staff, declared before
        // `admin` like the AI-governance console, so a professor does not need the Backoffice to
        // reach it. Which courses they see is decided by the Backoffice with T02 membership.
        {
          path: 'admin/reports/teacher',
          canMatch: [teacherPanelOutsideBackofficeGuard],
          loadChildren: withI18n(['admin'], () =>
            import('../../features/admin/slices/16-teacher-panel/teacher-panel.routes').then(
              m => m.TEACHER_PANEL_ROUTES,
            ),
          ),
        },
        {
          path: 'admin',
          title: sectionTitle('admin'),
          data: { breadcrumbHidden: true },
          canMatch: [backofficeEntryGuard],
          loadChildren: withI18n(
            [
              'admin',
              'challenges-misc',
              'courses',
              'courses-misc',
              'dashboards',
              'rubric-authoring',
            ],
            () => import('../../features/admin/admin.routes').then(m => m.ADMIN_ROUTES),
          ),
        },
        {
          path: 'dashboard',
          title: sectionTitle('dashboard'),
          data: { preload: true },
          loadChildren: withI18n(['challenges-misc', 'courses', 'courses-misc'], () =>
            import('../../features/dashboard/dashboard.routes').then(m => m.DASHBOARD_ROUTES),
          ),
        },

        // ── Unknown path with a session: the 404 keeps the topbar and the sidebar ──
        // Without a session it does not match: the namespace's own fallback answers, instead of the
        // shell's authGuard sending the visitor to login.
        {
          path: '**',
          canMatch: [(): boolean => inject(TokenStoreService).isAuthenticated()],
          loadComponent: withI18n([], () =>
            import('../ui/not-found-page/not-found-page.component').then(
              m => m.NotFoundPageComponent,
            ),
          ),
        },
      ],
    },
  ],
};
