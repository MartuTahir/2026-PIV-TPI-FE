import { Routes } from '@angular/router';
import { CourseListPageComponent } from './pages/course-list-page/course-list-page.component';
import { CourseDetailPageComponent } from './pages/course-detail-page/course-detail-page.component';

/**
 * Routes for the courses feature.
 */
export const COURSES_ROUTES: Routes = [
  { path: '', component: CourseListPageComponent },
  {
    path: 'import',
    loadComponent: () =>
      import('./pages/csv-import-page/csv-import-page.component').then(
        m => m.CsvImportPageComponent,
      ),
  },
  { path: ':courseId', component: CourseDetailPageComponent },
  {
    path: ':courseId/roster',
    loadComponent: () =>
      import('./pages/cohort-roster-page/cohort-roster-page.component').then(
        m => m.CohortRosterPageComponent,
      ),
  },
];
