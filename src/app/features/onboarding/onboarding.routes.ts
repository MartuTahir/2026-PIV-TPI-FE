import { Routes } from '@angular/router';
import { withI18n } from '../../core/i18n/with-i18n';

/**
 * Exported routes for the Onboarding feature.
 */
export const ONBOARDING_ROUTES: Routes = [
  {
    path: '',
    redirectTo: 'github',
    pathMatch: 'full',
  },
  {
    path: 'github',
    loadComponent: withI18n(['attempt-launch', 'challenges-misc', 'onboarding', 'profile'], () =>
      import('./pages/github-link-page/github-link-page.component').then(
        m => m.GithubLinkPageComponent,
      ),
    ),
  },
  {
    // After linking: prepare the computer. The same page as the wizard, on its last step.
    path: 'equipo',
    data: { equipment: true },
    loadComponent: () =>
      import('./pages/github-link-page/github-link-page.component').then(
        m => m.GithubLinkPageComponent,
      ),
  },
  {
    // GitHub OAuth return. The root still serves `vinculacion/callback` as a
    // legacy alias until the OAuth App config points here.
    path: 'github/callback',
    loadComponent: withI18n(['onboarding'], () =>
      import('./pages/git-link-callback-page/git-link-callback-page.component').then(
        m => m.GitLinkCallbackPageComponent,
      ),
    ),
  },
  {
    path: 'tour',
    loadComponent: withI18n(['onboarding'], () =>
      import('./pages/guided-tour-page/guided-tour-page.component').then(
        m => m.GuidedTourPageComponent,
      ),
    ),
  },
];
