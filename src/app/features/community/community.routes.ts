import { Type, inject } from '@angular/core';
import { Routes } from '@angular/router';

import { I18nPort } from '../../core/i18n';
import { unsavedChangesGuard } from '../../core/guards/unsaved-changes.guard';
import { communityEditorAccessGuard } from './data-access/community-editor-access.guard';
import { communityAccessGuard } from './data-access/community-access.guard';
import { CommunityAccessDeniedPageComponent } from './pages/community-access-denied-page/community-access-denied-page.component';
import { CommunityPageComponent } from './pages/community-page/community-page.component';

/**
 * Routes for the cohort community feature.
 */
export const COMMUNITY_ROUTES: Routes = [
  {
    path: '',
    title: () => inject(I18nPort).t('community.title'),
    canActivate: [communityAccessGuard],
    component: CommunityPageComponent,
  },
  {
    path: 'new',
    title: () => inject(I18nPort).t('community.postEditor.titleQuestion'),
    canActivate: [communityEditorAccessGuard],
    canDeactivate: [unsavedChangesGuard],
    loadComponent: loadPostEditor,
  },
  {
    // Same editor, loaded with the post. The creation guard would turn away an editor who cannot
    // post, so only the cohort access is checked here and the page enforces `canEditPost`.
    path: 'posts/:postId/edit',
    title: () => inject(I18nPort).t('community.thread.edit.title'),
    canActivate: [communityAccessGuard],
    canDeactivate: [unsavedChangesGuard],
    loadComponent: loadPostEditor,
  },
  {
    path: 'posts/:postId',
    canActivate: [communityAccessGuard],
    loadComponent: () =>
      import('./pages/thread-page/thread-page.component').then(m => m.ThreadPageComponent),
  },
  {
    // Moderation tray of the cohort. The access guard fills the community store with the
    // caller's permissions; the page itself explains when the caller may not moderate,
    // so there is no second guard hiding it behind a redirect that never says why.
    // No `title`: the page binds its own crumbs (Comunidad, Moderación); a route title would
    // add a second, misplaced crumb after the `Cursos` one of the parent route.
    path: 'moderation',
    canActivate: [communityAccessGuard],
    loadComponent: () =>
      import('./pages/moderation-page/moderation-page.component').then(
        m => m.ModerationPageComponent,
      ),
  },
  {
    // Moderators panel: assign, revoke and history. Like the tray, the page explains a
    // missing `canAssignModerators` itself instead of redirecting. No `title`, for the same
    // reason as the tray: the page binds its own crumbs.
    path: 'moderators',
    canActivate: [communityAccessGuard],
    loadComponent: () =>
      import('./pages/moderators-page/moderators-page.component').then(
        m => m.ModeratorsPageComponent,
      ),
  },
  {
    path: 'access-denied',
    title: () => inject(I18nPort).t('courses.accessDenied.title'),
    component: CommunityAccessDeniedPageComponent,
  },
];

/** Creating and editing load one editor and preserve query parameters. */
function loadPostEditor(): Promise<Type<unknown>> {
  return import('./pages/post-editor-page/post-editor-page.component').then(
    m => m.PostEditorPageComponent,
  );
}
