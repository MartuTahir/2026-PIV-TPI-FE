import { Routes } from '@angular/router';

import { authGuard, guestGuard } from '../../core/auth/auth.guard';

/**
 * Routes for the Auth feature — the single place where auth screens are
 * registered. Mounted at the root, outside the navbar shell.
 *
 * Three access levels:
 * - Guest only (`guestGuard`): screens that make no sense with a session.
 * - Public, no guard: email links. See the note on `activate` and `reset`.
 * - Session required, gates skipped (`authGuard`, no `gatesGuard`): the
 *   screens `gatesGuard` sends people to. Gating them would loop.
 */
export const AUTH_ROUTES: Routes = [
  // ── Guest only ─────────────────────────────────────────────────
  {
    // Login steps share the stage (mascot + spinning card), which stays mounted
    // between them. A pathless parent keeps the public URLs unchanged.
    path: '',
    loadComponent: () => import('./ui/auth-stage/auth-stage').then(m => m.AuthStage),
    children: [
      {
        path: 'login',
        canActivate: [guestGuard],
        loadComponent: () =>
          import('./pages/login-page/login-page.component').then(m => m.LoginPageComponent),
      },
      {
        // guestGuard only checks for a session. Being mid-login is enforced by the
        // page itself, which sends people back to /login without a pending challenge.
        path: 'verify-code',
        canActivate: [guestGuard],
        loadComponent: () =>
          import('./pages/verify-2fa-page/verify-2fa-page.component').then(
            m => m.Verify2faPageComponent,
          ),
      },
      {
        // Public email link (`/staff-invitation#token=`). No guestGuard: a session
        // must not drop the fragment before the page reads it.
        path: 'staff-invitation',
        loadComponent: () =>
          import('./pages/staff-invitation-page/staff-invitation.component').then(
            m => m.StaffInvitationComponent,
          ),
      },
    ],
  },
  {
    path: 'register',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./pages/register-page/register-page.component').then(m => m.RegisterPageComponent),
  },
  {
    path: 'register/confirmation',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./pages/register-confirmation-page/register-confirmation-page.component').then(
        m => m.RegisterConfirmationPageComponent,
      ),
  },
  {
    path: 'resend-activation',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./pages/resend-activation-page/resend-activation-page.component').then(
        m => m.ResendActivationPageComponent,
      ),
  },
  {
    path: 'forgot-password',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./pages/forgot-password-page/forgot-password-page.component').then(
        m => m.ForgotPasswordPageComponent,
      ),
  },

  // ── Public email links: deliberately NO guard ──────────────────
  // The backend emails `{FRONT_URL}/activate?token=...` and
  // `{FRONT_URL}/reset?token=...` (users-service RegistrationService and
  // PasswordService). A guard redirect builds a new URL without the query
  // string, so the token never reaches the page. With guestGuard, anyone who
  // opens the email in a browser that still holds a session (their own or
  // someone else's, on a shared machine) lands on the dashboard, and the link
  // keeps bouncing them for as long as that session lives. The pages validate
  // the token against the backend themselves, so no guard is needed.
  // These paths are an external contract: do not rename them without changing
  // the backend emails first.
  {
    path: 'activate',
    loadComponent: () =>
      import('./pages/activate-page/activate-page.component').then(m => m.ActivatePageComponent),
  },
  {
    path: 'reset',
    loadComponent: () =>
      import('./pages/reset-password-page/reset-password-page.component').then(
        m => m.ResetPasswordPageComponent,
      ),
  },
  {
    path: 'secondary-email',
    loadComponent: () =>
      import('./pages/secondary-email-page/secondary-email-page.component').then(
        m => m.SecondaryEmailPageComponent,
      ),
  },
  // ── Session required, gates skipped ────────────────────────────
  {
    path: 'account-pending',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/account-pending-page/account-pending-page.component').then(
        m => m.AccountPendingPageComponent,
      ),
  },
  {
    path: 'change-password',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/change-password-page/change-password-page.component').then(
        m => m.ChangePasswordPageComponent,
      ),
  },
];
