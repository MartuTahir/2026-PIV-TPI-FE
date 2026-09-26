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
    path: 'registro',
    loadComponent: () =>
      import('./pages/register-page/register-page.component').then(m => m.RegisterPageComponent),
  },
  {
    path: 'registro/confirmacion',
    loadComponent: () =>
      import('./pages/register-confirmation-page/register-confirmation-page.component').then(
        m => m.RegisterConfirmationPageComponent,
      ),
  },
  {
    path: 'activar',
    loadComponent: () =>
      import('./pages/activate-page/activate-page.component').then(m => m.ActivatePageComponent),
  },
  {
    // English alias for the link the backend sends: {FRONT_URL}/activate?token=...
    // Same component as `activar` on purpose, not a redirect: the token is
    // single-use and must not be dropped during navigation.
    path: 'activate',
    loadComponent: () =>
      import('./pages/activate-page/activate-page.component').then(m => m.ActivatePageComponent),
  },
  {
    path: 'reenviar-activacion',
    loadComponent: () =>
      import('./pages/resend-activation-page/resend-activation-page.component').then(
        m => m.ResendActivationPageComponent,
      ),
  },
  {
    path: 'recuperar-password',
    loadComponent: () =>
      import('./pages/forgot-password-page/forgot-password-page.component').then(
        m => m.ForgotPasswordPageComponent,
      ),
  },
  {
    path: 'restablecer-password',
    loadComponent: () =>
      import('./pages/reset-password-page/reset-password-page.component').then(
        m => m.ResetPasswordPageComponent,
      ),
  },
  {
    path: 'reset',
    loadComponent: () =>
      import('./pages/reset-password-page/reset-password-page.component').then(
        m => m.ResetPasswordPageComponent,
      ),
  },
];
