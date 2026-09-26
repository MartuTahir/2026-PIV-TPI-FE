import { Routes } from '@angular/router';

import { cohortProfessorGuard } from './data-access/cohort-professor.guard';
import { CohortLayoutPageComponent } from './pages/cohort-layout-page/cohort-layout-page.component';
import { CohortOverviewPageComponent } from './pages/cohort-overview-page/cohort-overview-page.component';
import { CourseListPageComponent } from './pages/course-list-page/course-list-page.component';

/**
 * Routes for the courses feature.
 */
export const COURSES_ROUTES: Routes = [
  { path: '', component: CourseListPageComponent },
  {
    path: ':cohortId',
    component: CohortLayoutPageComponent,
    canActivate: [cohortProfessorGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'overview' },
      { path: 'overview', component: CohortOverviewPageComponent },
      {
        path: 'roster',
        loadComponent: () =>
          import('./pages/cohort-submodule-page/cohort-submodule-page.component').then(
            m => m.CohortSubmodulePageComponent,
          ),
        data: { title: 'Padrón de Alumnos' },
      },
      {
        path: 'staff',
        loadComponent: () =>
          import('./pages/cohort-submodule-page/cohort-submodule-page.component').then(
            m => m.CohortSubmodulePageComponent,
          ),
        data: { title: 'Equipo Docente' },
      },
      {
        path: 'roadmap',
        loadComponent: () =>
          import('./pages/cohort-submodule-page/cohort-submodule-page.component').then(
            m => m.CohortSubmodulePageComponent,
          ),
        data: { title: 'Hoja de Ruta y Contenidos' },
      },
      {
        path: 'ranking',
        loadComponent: () =>
          import('./pages/cohort-submodule-page/cohort-submodule-page.component').then(
            m => m.CohortSubmodulePageComponent,
          ),
        data: { title: 'Ranking de la Cohorte' },
      },
    ],
  },
];
