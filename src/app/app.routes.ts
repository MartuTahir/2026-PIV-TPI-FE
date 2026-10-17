import { isDevMode } from '@angular/core';
import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guard';
import { gatesGuard } from './core/guards/gates.guard';
import { permissionGuard } from './core/guards/permission.guard';
import { MainLayoutComponent } from './core/layout/main-layout/main-layout.component';
import { onboardingGuard } from './features/onboarding/onboarding.guard';

/**
 * Root application routes.
 *
 * Auth screens: mounted from `AUTH_ROUTES`, outside the navbar shell. Each
 * screen declares its own guard there.
 * Protected routes (auth required): rendered under `MainLayoutComponent`
 * (navbar + router-outlet) and lazy-loaded per feature.
 */
export const routes: Routes = [
  // Public visual preview, omitted from production builds.
  ...(isDevMode()
    ? [
        {
          path: 'market-preview',
          component: MainLayoutComponent,
          data: { previewMode: true },
          loadChildren: () =>
            import('./features/marketplace/market-preview.routes').then(
              m => m.MARKET_PREVIEW_ROUTES,
            ),
        },
      ]
    : []),
  // ── Auth (public, guest-only and gate screens; guards live in AUTH_ROUTES) ─
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'login',
  },
  {
    // Empty path on purpose: when no auth screen matches, the router backtracks
    // to the shell below. Keep it before the shell and without pathMatch: 'full'.
    path: '',
    loadChildren: () => import('./features/auth/auth.routes').then(m => m.AUTH_ROUTES),
  },

  // ── Attendance scan: public on purpose, the student logs in from the page itself ──
  {
    path: 'attendance',
    loadChildren: () =>
      import('./features/courses/attendance-scan.routes').then(m => m.ATTENDANCE_SCAN_ROUTES),
  },

  // ── Harbor world (fullscreen 3D dock, outside the navbar shell) ─
  // Immersive WebGL experience: placed outside MainLayoutComponent so the canvas
  // commands the full viewport (100vw x 100dvh) without navbar clipping, sidebar
  // constraints, or parent scrollbar interference. It retains full security via
  // authGuard and gatesGuard; exit back to the platform is provided in-world via
  // the accessible "Back to courses" link.
  {
    path: 'harbor',
    canActivate: [authGuard, gatesGuard],
    loadChildren: () => import('./features/harbor/harbor.routes').then(m => m.HARBOR_ROUTES),
  },

  // ── Protected Routes (require authentication, rendered with the navbar) ─
  {
    path: '',
    component: MainLayoutComponent,
    canActivate: [authGuard],
    children: [
      {
        path: 'onboarding',
        canActivate: [onboardingGuard],
        loadChildren: () =>
          import('./features/onboarding/onboarding.routes').then(m => m.ONBOARDING_ROUTES),
      },
      {
        // Legacy alias of `onboarding/github/callback`, kept because the GitHub
        // OAuth App and GITHUB_REDIRECT_URI (tpi-compose) still point here.
        // Same component, not a redirect: `code` and `state` are single-use.
        // Delete once both are switched, planned with the next OAuth key rotation.
        path: 'vinculacion/callback',
        loadComponent: () =>
          import('./features/onboarding/pages/git-link-callback-page/git-link-callback-page.component').then(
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
              import('./features/profile/profile.routes').then(m => m.PROFILE_ROUTES),
          },

          // ── G02: Courses & Enrollment ──────────────────────────────
          {
            path: 'courses',
            loadChildren: () =>
              import('./features/courses/courses.routes').then(m => m.COURSES_ROUTES),
          },

          // ── G03 + G04 + G05: Challenges (Engine + Theory + Practice) ─
          {
            path: 'challenges',
            loadChildren: () =>
              import('./features/challenges/challenges.routes').then(m => m.CHALLENGES_ROUTES),
          },

          // Student attempt history: its own mount so it does not depend on the
          // authoring hub above, which only PROFESSOR opens.
          {
            path: 'attempts',
            loadChildren: () =>
              import('./features/challenges/attempts.routes').then(m => m.ATTEMPTS_ROUTES),
          },

          // ── G07: AI Tutor & Evaluation ─────────────────────────────
          {
            path: 'ai-tutor',
            loadChildren: () =>
              import('./features/ai-tutor/ai-tutor.routes').then(m => m.AI_TUTOR_ROUTES),
          },

          // ── G08: Accounting (Gamification Ledger) ──────────────────
          {
            path: 'accounting',
            loadChildren: () =>
              import('./features/accounting/accounting.routes').then(m => m.ACCOUNTING_ROUTES),
          },

          // ── G09: Marketplace & Auctions ─────────────────────────────
          {
            path: 'marketplace',
            loadChildren: () =>
              import('./features/marketplace/marketplace.routes').then(m => m.MARKETPLACE_ROUTES),
          },

          // ── G10: Roadmap & Progress (Ranking, Levels, Achievements) ─
          {
            path: 'roadmap',
            loadChildren: () =>
              import('./features/roadmap/roadmap.routes').then(m => m.ROADMAP_ROUTES),
          },

          // ── G10: Ranking ────────────────────────────────────────────
          {
            path: 'ranking',
            loadChildren: () =>
              import('./features/ranking/ranking.routes').then(m => m.RANKING_ROUTES),
          },

          // ── G11: Social (Chat & Notifications) ──────────────────────
          {
            path: 'chat',
            loadChildren: () => import('./features/chat/chat.routes').then(m => m.CHAT_ROUTES),
          },

          // ── G11: Notifications ──────────────────────────────────────
          {
            path: 'notifications',
            loadChildren: () =>
              import('./features/notifications/notifications.routes').then(
                m => m.NOTIFICATIONS_ROUTES,
              ),
          },

          // ── G04: Surveys (CSAT) ──────────────────────────────────────
          {
            path: 'surveys',
            loadChildren: () =>
              import('./features/surveys/surveys.routes').then(m => m.SURVEYS_ROUTES),
          },

          // ── G11: AI governance (HU 2/6) ─────────────────────────────
          // Before `admin`: notifications stamps `/admin/ia-governance/...` into
          // alerts, and the recipients are the professor and ADMIN, not the
          // backoffice pair that guards the route below.
          {
            path: 'admin/ia-governance',
            canMatch: [permissionGuard('viewIaGovernanceAlerts')],
            loadChildren: () =>
              import('./features/ia-governance/ia-governance.routes').then(
                m => m.IA_GOVERNANCE_ROUTES,
              ),
          },

          // ── G12: Backoffice (Admin) ──────────────────────────────────
          {
            path: 'admin',
            canMatch: [permissionGuard('manageUsers')],
            loadChildren: () => import('./features/admin/admin.routes').then(m => m.ADMIN_ROUTES),
          },

          // ── Dashboard ─────────────────────────────────────────────────
          {
            path: 'dashboard',
            loadChildren: () =>
              import('./features/dashboard/dashboard.routes').then(m => m.DASHBOARD_ROUTES),
          },
        ],
      },
    ],
  },

  // ── Fallback ───────────────────────────────────────────────────
  {
    path: '**',
    redirectTo: 'login',
  },
];
