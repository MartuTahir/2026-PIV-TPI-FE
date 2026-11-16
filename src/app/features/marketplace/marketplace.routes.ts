import { inject } from '@angular/core';
import { CanMatchFn, Router, Routes, UrlMatcher, UrlSegment, UrlTree } from '@angular/router';
import { I18nPort } from '../../core/i18n';

import { permissionGuard } from '../../core/guards/permission.guard';
import { PermissionsService } from '../../core/services/permissions.service';

import {
  DEFAULT_HEADING,
  DEFAULT_SUBTITLE,
  STUDENT_HEADING,
  STUDENT_SUBTITLE,
} from './pages/catalog-manage-list-page/catalog-manage-list-headings';
import { unsavedChangesGuard } from '../../core/guards/unsaved-changes.guard';
import { withI18n } from '../../core/i18n/with-i18n';

/**
 * Lets `/marketplace` fall through to the next route instead of redirecting:
 * unlike `permissionGuard`, a user without the capability is not sent away,
 * they get the course picker in enter mode (the next `''` route). Reads the
 * shared permission policy, so the roles are not re-checked here.
 */
const canPickCatalogCohort: CanMatchFn = () =>
  inject(PermissionsService).can('manageCourseCatalog');

/**
 * The routes of one course's market management, embedded in the course shell
 * (`/courses/:cohortId/market`), which supplies `courseId` as route data.
 */
export const MANAGE_COURSE_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: withI18n(['marketplace'], () =>
      import('./pages/catalog-manage-page/catalog-manage-page.component').then(
        m => m.CatalogManagePageComponent,
      ),
    ),
  },
  {
    path: 'publish',
    canDeactivate: [unsavedChangesGuard],
    title: () => inject(I18nPort).t('marketplace.manage.publishTitle'),
    loadComponent: withI18n(['marketplace'], () =>
      import('./pages/publish-offer-page/publish-offer-page.component').then(
        m => m.PublishOfferPageComponent,
      ),
    ),
  },
  {
    path: 'edit/:offerId',
    canDeactivate: [unsavedChangesGuard],
    title: () => inject(I18nPort).t('marketplace.manage.editTitle'),
    loadComponent: withI18n(['marketplace'], () =>
      import('./pages/edit-offer-page/edit-offer-page.component').then(
        m => m.EditOfferPageComponent,
      ),
    ),
  },
  // The section was called Análisis: its old links land on the screen that replaced it.
  { path: 'sales', redirectTo: 'movements', pathMatch: 'full' },
  {
    path: 'movements',
    title: () => inject(I18nPort).t('marketplace.professor.nav.movements'),
    // Reached from the shell sidebar: the course header shrinks and the market tabs stay out.
    // Its shell draws its own course switcher, so the layout's stays out.
    data: { compactCourseHeader: true, staffCourseSwitcher: false },
    loadComponent: withI18n(['marketplace'], () =>
      import('../accounting/pages/staff-movements-shell/staff-movements-shell.component').then(
        m => m.StaffMovementsShellComponent,
      ),
    ),
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: withI18n(['accounting', 'marketplace'], () =>
          import('../accounting/pages/staff-economy-page/staff-economy-page.component').then(
            m => m.StaffEconomyPageComponent,
          ),
        ),
      },
      // The ranking left this section (it has its own in the menu): its old links land here.
      { path: '**', redirectTo: '' },
    ],
  },
  {
    path: 'auctions',
    title: () => inject(I18nPort).t('marketplace.professor.nav.auctions'),
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: withI18n(['marketplace'], () =>
          import('./pages/auctions-manage-page/auctions-manage-page.component').then(
            m => m.AuctionsManagePageComponent,
          ),
        ),
      },
      {
        path: 'new',
        title: () => inject(I18nPort).t('marketplace.professor.auctions.form.createTitle'),
        canDeactivate: [unsavedChangesGuard],
        loadComponent: withI18n(['marketplace'], () =>
          import('./pages/auction-form-page/auction-form-page.component').then(
            m => m.AuctionFormPageComponent,
          ),
        ),
      },
      {
        path: ':auctionId',
        title: () => inject(I18nPort).t('marketplace.professor.auctions.detail.titleFallback'),
        children: [
          {
            path: '',
            pathMatch: 'full',
            loadComponent: withI18n(['marketplace'], () =>
              import('./pages/auction-detail-manage-page/auction-detail-manage-page.component').then(
                m => m.AuctionDetailManagePageComponent,
              ),
            ),
          },
          {
            path: 'edit',
            title: () => inject(I18nPort).t('marketplace.professor.auctions.form.editTitle'),
            canDeactivate: [unsavedChangesGuard],
            loadComponent: withI18n(['marketplace'], () =>
              import('./pages/auction-form-page/auction-form-page.component').then(
                m => m.AuctionFormPageComponent,
              ),
            ),
          },
        ],
      },
    ],
  },
  {
    path: 'goals',
    title: () => inject(I18nPort).t('marketplace.goals.manage.title'),
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: withI18n(['marketplace'], () =>
          import('./pages/course-goals-manage-page/course-goals-manage-page.component').then(
            m => m.CourseGoalsManagePageComponent,
          ),
        ),
      },
      {
        path: 'publish',
        canDeactivate: [unsavedChangesGuard],
        title: () => inject(I18nPort).t('marketplace.goals.manage.createTitle'),
        loadComponent: withI18n(['marketplace'], () =>
          import('./pages/publish-goal-page/publish-goal-page.component').then(
            m => m.PublishGoalPageComponent,
          ),
        ),
      },
      {
        path: ':goalId',
        title: () => inject(I18nPort).t('marketplace.goals.manage.detail.titleFallback'),
        children: [
          {
            path: '',
            pathMatch: 'full',
            loadComponent: withI18n(['marketplace'], () =>
              import('./pages/goal-detail-manage-page/goal-detail-manage-page.component').then(
                m => m.GoalDetailManagePageComponent,
              ),
            ),
          },
          {
            path: 'edit',
            canDeactivate: [unsavedChangesGuard],
            title: () => inject(I18nPort).t('marketplace.goals.manage.editTitle'),
            loadComponent: withI18n(['marketplace'], () =>
              import('./pages/edit-goal-page/edit-goal-page.component').then(
                m => m.EditGoalPageComponent,
              ),
            ),
          },
        ],
      },
    ],
  },
  {
    path: 'chests',
    title: () => inject(I18nPort).t('marketplace.chests.manage.title'),
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: withI18n(['marketplace'], () =>
          import('./pages/chests-manage-page/chests-manage-page.component').then(
            m => m.ChestsManagePageComponent,
          ),
        ),
      },
      {
        path: 'new',
        canDeactivate: [unsavedChangesGuard],
        title: () => inject(I18nPort).t('marketplace.chests.manage.createTitle'),
        loadComponent: withI18n(['marketplace'], () =>
          import('./pages/chest-publish-manage-page/chest-publish-manage-page.component').then(
            m => m.ChestPublishManagePageComponent,
          ),
        ),
      },
      {
        path: 'publish',
        redirectTo: 'new',
        pathMatch: 'full',
      },
      {
        path: ':chestId',
        title: () => inject(I18nPort).t('marketplace.chests.manage.detail.titleFallback'),
        children: [
          {
            path: '',
            pathMatch: 'full',
            loadComponent: withI18n(['marketplace'], () =>
              import('./pages/chest-detail-manage-page/chest-detail-manage-page.component').then(
                m => m.ChestDetailManagePageComponent,
              ),
            ),
          },
          {
            path: 'edit',
            canDeactivate: [unsavedChangesGuard],
            title: () => inject(I18nPort).t('marketplace.chests.manage.editTitle'),
            loadComponent: withI18n(['marketplace'], () =>
              import('./pages/chest-edit-manage-page/chest-edit-manage-page.component').then(
                m => m.ChestEditManagePageComponent,
              ),
            ),
          },
        ],
      },
    ],
  },
];

/**
 * Matches any course management sub-path under `manage/` (`manage/:courseId` and its children)
 * to redirect to the embedded course market at `/courses/:courseId/market/**`.
 */
export const manageCourseRedirectMatcher: UrlMatcher = (segments: UrlSegment[]) => {
  if (segments.length === 0) return null;
  return {
    consumed: segments,
    posParams: { courseId: segments[0] },
  };
};

export const MARKETPLACE_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    canMatch: [canPickCatalogCohort],
    loadComponent: withI18n(['courses', 'marketplace'], () =>
      import('./pages/catalog-manage-list-page/catalog-manage-list-page.component').then(
        m => m.CatalogManageListPageComponent,
      ),
    ),
    data: {
      heading: DEFAULT_HEADING,
      subtitle: DEFAULT_SUBTITLE,
      status: 'ACTIVE',
    },
  },
  {
    path: '',
    pathMatch: 'full',
    loadComponent: withI18n(['courses', 'marketplace'], () =>
      import('./pages/catalog-manage-list-page/catalog-manage-list-page.component').then(
        m => m.CatalogManageListPageComponent,
      ),
    ),
    data: {
      mode: 'enter',
      heading: STUDENT_HEADING,
      subtitle: STUDENT_SUBTITLE,
    },
  },
  // The student's course market lives in the course shell now; old links and bookmarks
  // (`course/:courseId/**`) land on its equivalent. Orders and the inventory have no
  // page of their own any more, so they land on the market dashboard.
  {
    path: 'course',
    children: [
      {
        matcher: manageCourseRedirectMatcher,
        redirectTo: ({ url, queryParams, fragment }): UrlTree => {
          const courseId = url[0]?.path;
          const rest = url.slice(1).map(s => s.path);
          const target = rest[0] === 'orders' || rest[0] === 'inventory' ? [] : rest;
          return inject(Router).createUrlTree(['/courses', courseId, 'market', ...target], {
            queryParams,
            fragment: fragment ?? undefined,
          });
        },
      },
    ],
  },
  // Auctions belong to a course (course/:courseId/auctions); the old global
  // path leads to the course picker instead of showing auctions without a course.
  { path: 'auctions', redirectTo: '', pathMatch: 'full' },
  // Offers and the inventory belong to a course: the old course-less paths
  // lead to the course picker.
  { path: 'offers/:offerId', redirectTo: '', pathMatch: 'full' },
  { path: 'inventory', redirectTo: '', pathMatch: 'full' },
  // The management screens hang from one another, so the top bar names each level: Gestión ›
  // Catálogo › Metas colectivas › the screen. A level without `title` adds no crumb.
  {
    path: 'manage',
    title: () => inject(I18nPort).t('breadcrumb.manage'),
    children: [
      {
        path: '',
        pathMatch: 'full',
        canMatch: [permissionGuard('manageCourseCatalog')],
        loadComponent: withI18n(['courses', 'marketplace'], () =>
          import('./pages/catalog-manage-list-page/catalog-manage-list-page.component').then(
            m => m.CatalogManageListPageComponent,
          ),
        ),
        data: { heading: DEFAULT_HEADING, subtitle: DEFAULT_SUBTITLE },
      },
      {
        matcher: manageCourseRedirectMatcher,
        redirectTo: ({ url, queryParams, fragment }): UrlTree => {
          const courseId = url[0]?.path;
          const rest = url.slice(1).map(s => s.path);
          return inject(Router).createUrlTree(['/courses', courseId, 'market', ...rest], {
            queryParams,
            fragment: fragment ?? undefined,
          });
        },
      },
    ],
  },
];
