import { Routes } from '@angular/router';
import { CourseListPageComponent } from './pages/course-list-page/course-list-page.component';
import { CourseDetailPageComponent } from './pages/course-detail-page/course-detail-page.component';
import { cohortMembershipGuard } from './data-access/cohort-membership.guard';

/**
 * Routes for the courses feature.
 */
export const COURSES_ROUTES: Routes = [
  { path: '', component: CourseListPageComponent },
  {
    path: 'access-denied',
    loadComponent: () =>
      import('./pages/access-denied-page/access-denied-page.component').then(
        m => m.AccessDeniedPageComponent,
      ),
  },
  { path: ':courseId', component: CourseDetailPageComponent, canActivate: [cohortMembershipGuard] },
  {
    path: ':courseId/roster',
    canActivate: [cohortMembershipGuard],
    loadComponent: () =>
      import('./pages/course-list-page/course-list-page.component').then(
        m => m.CourseListPageComponent,
      ),
  },
];
