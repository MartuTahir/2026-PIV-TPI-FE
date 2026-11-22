import { inject } from '@angular/core';
import { CanMatchFn, Router, Routes, UrlTree } from '@angular/router';

import { defaultIfEmpty, map } from 'rxjs';

import { attemptedNavigationUrl } from '../../core/auth/auth-navigation.util';
import { PermissionsService } from '../../core/services/permissions.service';
import { TokenStoreService } from '../../core/services/token-store.service';
import { UserCapabilitiesService } from '../../core/services/user-capabilities.service';

/**
 * Guards staff-only room authoring routes (`:courseId/rooms/new` and `:courseId/rooms/:roomId/edit`)
 * by the same `manageCourseCatalog` capability the marketplace uses. A student opening one is
 * redirected straight to that course's game rooms instead of seeing an access-denied form shell.
 */
export const casinoStaffRoomGuard: CanMatchFn = (_route, segments) => {
  const permissions = inject(PermissionsService);
  const tokenStore = inject(TokenStoreService);
  const router = inject(Router);
  const capabilities = inject(UserCapabilitiesService);

  // Anonymous visitors fall through so the parent authGuard redirects to login with returnUrl.
  if (!tokenStore.isAuthenticated()) return true;

  // Unknown capabilities (failed or empty load) let the route through: the backend still enforces access.
  const evaluate = (state: string): boolean | UrlTree => {
    if (!tokenStore.isAuthenticated() || state === 'error') return true;
    if (permissions.can('manageCourseCatalog')) return true;
    const courseId = segments[0]?.path;
    const attempted = attemptedNavigationUrl(router);
    const attemptedSegments = attempted
      ? (router.parseUrl(router.serializeUrl(attempted)).root.children['primary']?.segments ?? [])
      : [];
    const orgSlug = attemptedSegments[0]?.path === 'o' ? attemptedSegments[1]?.path : undefined;
    const base = orgSlug ? ['/o', orgSlug, 'game-rooms'] : ['/game-rooms'];
    return router.createUrlTree(courseId ? [...base, courseId] : base);
  };

  const state = capabilities.state();
  if (state !== 'loading') return evaluate(state);
  return capabilities.ensureLoaded().pipe(defaultIfEmpty('error' as const), map(evaluate));
};

/**
 * Game Room (`/game-rooms`): the course picker, then the rooms of the picked course, the detail
 * of one and, for the staff, the form that creates or edits one. Open to every signed-in role: the
 * pages ask the staff or the student routes of tpi-market by capability, staff-only form routes
 * redirect students back to the course rooms, and the backend refuses a course the person does not
 * belong to.
 */
export const CASINO_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () =>
      import('./pages/casino-course-picker-page/casino-course-picker-page.component').then(
        m => m.CasinoCoursePickerPageComponent,
      ),
  },
  {
    path: ':courseId',
    loadComponent: () =>
      import('./pages/casino-rooms-page/casino-rooms-page.component').then(
        m => m.CasinoRoomsPageComponent,
      ),
  },
  {
    path: ':courseId/rooms/new',
    canMatch: [casinoStaffRoomGuard],
    loadComponent: () =>
      import('./pages/casino-room-form-page/casino-room-form-page.component').then(
        m => m.CasinoRoomFormPageComponent,
      ),
  },
  {
    path: ':courseId/rooms/:roomId/edit',
    canMatch: [casinoStaffRoomGuard],
    loadComponent: () =>
      import('./pages/casino-room-form-page/casino-room-form-page.component').then(
        m => m.CasinoRoomFormPageComponent,
      ),
  },
  {
    path: ':courseId/rooms/:roomId/play',
    loadComponent: () =>
      import('./pages/casino-play-page/casino-play-page.component').then(
        m => m.CasinoPlayPageComponent,
      ),
  },
  {
    path: ':courseId/rooms/:roomId',
    loadComponent: () =>
      import('./pages/casino-room-detail-page/casino-room-detail-page.component').then(
        m => m.CasinoRoomDetailPageComponent,
      ),
  },
];
