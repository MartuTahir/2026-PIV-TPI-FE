import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/auth.guard';
import { gatesGuard } from './core/guards/gates.guard';
import { permissionGuard } from './core/guards/permission.guard';
import { MainLayoutComponent } from './core/layout/main-layout/main-layout.component';

/**
 * Root application routes.
 *
 * Public routes (no auth required): login, registration, activation and
 * account-pending pages.
 * Protected routes (auth required): rendered under `MainLayoutComponent`
 * (navbar + router-outlet) and lazy-loaded per feature.
 */
export const routes: Routes = [
  // ── Public Routes ──────────────────────────────────────────────
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'login',
  },
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/auth/pages/login-page/login-page.component').then(
        m => m.LoginPageComponent,
      ),
  },
  {
    path: 'verificar-codigo',
    loadComponent: () =>
      import('./features/auth/pages/verify-2fa-page/verify-2fa-page.component').then(
        m => m.Verify2faPageComponent,
      ),
  },
  {
    path: 'register',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/auth/pages/register-page/register-page.component').then(
        m => m.RegisterPageComponent,
      ),
  },
  {
    path: 'register/confirmation',
    loadComponent: () =>
      import('./features/auth/pages/register-confirmation-page/register-confirmation-page.component').then(
        m => m.RegisterConfirmationPageComponent,
      ),
  },
  {
    path: 'activar',
    loadComponent: () =>
      import('./features/auth/pages/activate-page/activate-page.component').then(
        m => m.ActivatePageComponent,
      ),
  },
  {
    // English alias for the link the backend sends: {FRONT_URL}/activate?token=...
    // Same component as `activar` on purpose, not a redirect: the token is
    // single-use and must not be dropped during navigation.
    path: 'activate',
    loadComponent: () =>
      import('./features/auth/pages/activate-page/activate-page.component').then(
        m => m.ActivatePageComponent,
      ),
  },
  {
    path: 'reenviar-activacion',
    loadComponent: () =>
      import('./features/auth/pages/resend-activation-page/resend-activation-page.component').then(
        m => m.ResendActivationPageComponent,
      ),
  },
  {
    path: 'cuenta-pendiente',
    loadComponent: () =>
      import('./features/auth/pages/account-pending-page/account-pending-page.component').then(
        m => m.AccountPendingPageComponent,
      ),
  },
  {
    path: 'change-password',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/auth/pages/change-password-page/change-password-page.component').then(
        m => m.ChangePasswordPageComponent,
      ),
  },

  // ── Protected Routes (require authentication, rendered with the navbar) ─
  {
    path: '',
    component: MainLayoutComponent,
    canActivate: [authGuard],
    children: [
      {
        path: 'onboarding',
        loadChildren: () =>
          import('./features/onboarding/onboarding.routes').then(m => m.ONBOARDING_ROUTES),
      },
      {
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

          // ── G07: AI Tutor & Evaluation ─────────────────────────────
          {
            path: 'ai-tutor',
            loadChildren: () =>
              import('./features/ai-tutor/ai-tutor.routes').then(m => m.AI_TUTOR_ROUTES),
          },

          // ── G08: Bank (Gamification Ledger) ────────────────────────
          {
            path: 'bank',
            loadChildren: () => import('./features/bank/bank.routes').then(m => m.BANK_ROUTES),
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
