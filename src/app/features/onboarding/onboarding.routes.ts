import { Routes } from '@angular/router';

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
    loadComponent: () =>
      import('./pages/github-link-page/github-link-page.component').then(
        m => m.GithubLinkPageComponent,
      ),
  },
  {
    // GitHub OAuth return. The root still serves `vinculacion/callback` as a
    // legacy alias until the OAuth App config points here.
    path: 'github/callback',
    loadComponent: () =>
      import('./pages/git-link-callback-page/git-link-callback-page.component').then(
        m => m.GitLinkCallbackPageComponent,
      ),
  },
  {
    path: 'avatar',
    loadComponent: () =>
      import('./pages/avatar-selection-page/avatar-selection-page.component').then(
        m => m.AvatarSelectionPageComponent,
      ),
  },
  {
    path: 'tour',
    loadComponent: () =>
      import('./pages/guided-tour-page/guided-tour-page.component').then(
        m => m.GuidedTourPageComponent,
      ),
  },
];
