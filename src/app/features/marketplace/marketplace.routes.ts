import { inject } from '@angular/core';
import { CanMatchFn, Router, Routes, UrlMatcher, UrlSegment, UrlTree } from '@angular/router';
import { I18nPort } from '../../core/i18n';

import { permissionGuard } from '../../core/guards/permission.guard';
import { PermissionsService } from '../../core/services/permissions.service';

import { MarketDashboardPageComponent } from './pages/market-dashboard-page/market-dashboard-page.component';
import { StudentOrdersPageComponent } from './pages/student-orders-page/student-orders-page.component';
import { CourseInventoryPageComponent } from './pages/course-inventory-page/course-inventory-page.component';
import { CatalogPageComponent } from './pages/catalog-page/catalog-page.component';
import { CourseMarketComingSoonPageComponent } from './pages/course-market-coming-soon-page/course-market-coming-soon-page.component';
import { OfferDetailPageComponent } from './pages/offer-detail-page/offer-detail-page.component';
import {
  CatalogManageListPageComponent,
  DEFAULT_HEADING,
  DEFAULT_SUBTITLE,
  STUDENT_HEADING,
  STUDENT_SUBTITLE,
} from './pages/catalog-manage-list-page/catalog-manage-list-page.component';
import { CatalogManagePageComponent } from './pages/catalog-manage-page/catalog-manage-page.component';
import { PublishOfferPageComponent } from './pages/publish-offer-page/publish-offer-page.component';
import { EditOfferPageComponent } from './pages/edit-offer-page/edit-offer-page.component';
import { SalesSummaryPageComponent } from './pages/sales-summary-page/sales-summary-page.component';
import { unsavedChangesGuard } from '../../core/guards/unsaved-changes.guard';
import { CourseGoalsManagePageComponent } from './pages/course-goals-manage-page/course-goals-manage-page.component';
import { PublishGoalPageComponent } from './pages/publish-goal-page/publish-goal-page.component';
import { GoalDetailManagePageComponent } from './pages/goal-detail-manage-page/goal-detail-manage-page.component';
import { EditGoalPageComponent } from './pages/edit-goal-page/edit-goal-page.component';
import { CourseGoalsStudentPageComponent } from './pages/course-goals-student-page/course-goals-student-page.component';
import { GoalDetailStudentPageComponent } from './pages/goal-detail-student-page/goal-detail-student-page.component';
import { CourseAuctionsStudentPageComponent } from './pages/course-auctions-student-page/course-auctions-student-page.component';
import { AuctionsManagePageComponent } from './pages/auctions-manage-page/auctions-manage-page.component';
import { AuctionDetailManagePageComponent } from './pages/auction-detail-manage-page/auction-detail-manage-page.component';
import { AuctionFormPageComponent } from './pages/auction-form-page/auction-form-page.component';
import { ChestsManagePageComponent } from './pages/chests-manage-page/chests-manage-page.component';
import { ChestPublishManagePageComponent } from './pages/chest-publish-manage-page/chest-publish-manage-page.component';
import { ChestEditManagePageComponent } from './pages/chest-edit-manage-page/chest-edit-manage-page.component';
import { ChestDetailManagePageComponent } from './pages/chest-detail-manage-page/chest-detail-manage-page.component';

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
  { path: '', pathMatch: 'full', component: CatalogManagePageComponent },
  {
    path: 'publish',
    canDeactivate: [unsavedChangesGuard],
    title: () => inject(I18nPort).t('marketplace.manage.publishTitle'),
    component: PublishOfferPageComponent,
  },
  {
    path: 'edit/:offerId',
    canDeactivate: [unsavedChangesGuard],
    title: () => inject(I18nPort).t('marketplace.manage.editTitle'),
    component: EditOfferPageComponent,
  },
  {
    path: 'sales',
    title: () => inject(I18nPort).t('marketplace.professor.nav.analysis'),
    component: SalesSummaryPageComponent,
  },
  {
    path: 'auctions',
    title: () => inject(I18nPort).t('marketplace.professor.nav.auctions'),
    children: [
      { path: '', pathMatch: 'full', component: AuctionsManagePageComponent },
      {
        path: 'new',
        title: () => inject(I18nPort).t('marketplace.professor.auctions.form.createTitle'),
        canDeactivate: [unsavedChangesGuard],
        component: AuctionFormPageComponent,
      },
      {
        path: ':auctionId',
        title: () => inject(I18nPort).t('marketplace.professor.auctions.detail.titleFallback'),
        children: [
          { path: '', pathMatch: 'full', component: AuctionDetailManagePageComponent },
          {
            path: 'edit',
            title: () => inject(I18nPort).t('marketplace.professor.auctions.form.editTitle'),
            canDeactivate: [unsavedChangesGuard],
            component: AuctionFormPageComponent,
          },
        ],
      },
    ],
  },
  {
    path: 'goals',
    title: () => inject(I18nPort).t('marketplace.goals.manage.title'),
    children: [
      { path: '', pathMatch: 'full', component: CourseGoalsManagePageComponent },
      {
        path: 'publish',
        canDeactivate: [unsavedChangesGuard],
        title: () => inject(I18nPort).t('marketplace.goals.manage.createTitle'),
        component: PublishGoalPageComponent,
      },
      {
        path: ':goalId',
        title: () => inject(I18nPort).t('marketplace.goals.manage.detail.titleFallback'),
        children: [
          { path: '', pathMatch: 'full', component: GoalDetailManagePageComponent },
          {
            path: 'edit',
            canDeactivate: [unsavedChangesGuard],
            title: () => inject(I18nPort).t('marketplace.goals.manage.editTitle'),
            component: EditGoalPageComponent,
          },
        ],
      },
    ],
  },
  {
    path: 'chests',
    title: () => inject(I18nPort).t('marketplace.chests.manage.title'),
    children: [
      { path: '', pathMatch: 'full', component: ChestsManagePageComponent },
      {
        path: 'publish',
        canDeactivate: [unsavedChangesGuard],
        title: () => inject(I18nPort).t('marketplace.chests.manage.createTitle'),
        component: ChestPublishManagePageComponent,
      },
      {
        path: 'new',
        redirectTo: 'publish',
        pathMatch: 'full',
      },
      {
        path: ':chestId',
        title: () => inject(I18nPort).t('marketplace.chests.manage.detail.titleFallback'),
        children: [
          { path: '', pathMatch: 'full', component: ChestDetailManagePageComponent },
          {
            path: 'edit',
            canDeactivate: [unsavedChangesGuard],
            title: () => inject(I18nPort).t('marketplace.chests.manage.editTitle'),
            component: ChestEditManagePageComponent,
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
    component: CatalogManageListPageComponent,
    data: {
      heading: DEFAULT_HEADING,
      subtitle: DEFAULT_SUBTITLE,
      status: 'ACTIVE',
    },
  },
  {
    path: '',
    pathMatch: 'full',
    component: CatalogManageListPageComponent,
    data: {
      mode: 'enter',
      heading: STUDENT_HEADING,
      subtitle: STUDENT_SUBTITLE,
    },
  },
  { path: 'course/:courseId', component: MarketDashboardPageComponent },
  { path: 'course/:courseId/catalog', component: CatalogPageComponent },
  {
    path: 'course/:courseId/offers/:offerId',
    title: () => inject(I18nPort).t('breadcrumb.offer'),
    component: OfferDetailPageComponent,
  },
  { path: 'course/:courseId/orders', component: StudentOrdersPageComponent },
  { path: 'course/:courseId/inventory', component: CourseInventoryPageComponent },
  {
    path: 'course/:courseId/auctions',
    title: () => inject(I18nPort).t('marketplace.studentAuctions.title'),
    component: CourseAuctionsStudentPageComponent,
  },
  { path: 'course/:courseId/goals', component: CourseGoalsStudentPageComponent },
  {
    path: 'course/:courseId/goals/:goalId',
    title: () => inject(I18nPort).t('breadcrumb.goal'),
    component: GoalDetailStudentPageComponent,
  },
  {
    path: 'course/:courseId/chests',
    component: CourseMarketComingSoonPageComponent,
    data: {
      title: 'marketplace.dashboard.teasers.chest',
      description: 'marketplace.dashboard.chestsDescription',
      icon: 'clock',
    },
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
        component: CatalogManageListPageComponent,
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
