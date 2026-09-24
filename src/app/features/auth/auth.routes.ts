import { Routes } from '@angular/router';

/**
 * Routes for the Auth feature.
 */
export const AUTH_ROUTES: Routes = [
  {
    path: 'login',
    loadComponent: () =>
      import('./pages/login-page/login-page.component').then(m => m.LoginPageComponent),
  },
  {
    path: 'register',
    loadComponent: () =>
      import('./pages/register-page/register-page.component').then(m => m.RegisterPageComponent),
  },
  {
    path: 'verify-email',
    loadComponent: () =>
      import('./pages/verify-email-page/verify-email-page.component').then(
        m => m.VerifyEmailPageComponent,
      ),
  },
  {
    path: 'account-pending',
    loadComponent: () =>
      import('./pages/account-pending-page/account-pending-page.component').then(
        m => m.AccountPendingPageComponent,
      ),
  },
];
