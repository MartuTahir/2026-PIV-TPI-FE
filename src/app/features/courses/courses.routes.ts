import { Routes } from '@angular/router';

import { cohortProfessorGuard } from './data-access/cohort-professor.guard';
import { CohortGeneralPageComponent } from './pages/cohort-general-page/cohort-general-page.component';
import { CohortLayoutPageComponent } from './pages/cohort-layout-page/cohort-layout-page.component';
import { CourseListPageComponent } from './pages/course-list-page/course-list-page.component';

/**
 * Routes for the courses feature.
 *
 * `import` must stay declared before `:cohortId`: Angular matches routes in
 * order, so a static segment placed after the parameter would be swallowed by
 * the cohort layout.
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
  {
    path: ':cohortId',
    component: CohortLayoutPageComponent,
    canActivate: [cohortProfessorGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'general' },
      { path: 'general', component: CohortGeneralPageComponent },
      {
        path: 'roster',
        loadComponent: () =>
          import('./pages/cohort-roster-page/cohort-roster-page.component').then(
            m => m.CohortRosterPageComponent,
          ),
        data: {
          title: 'Padrón de Alumnos',
          description: 'Gestión y padrón de alumnos matriculados en la cohorte.',
        },
      },
      {
        path: 'pending-requests',
        loadComponent: () =>
          import('./pages/cohort-submodule-page/cohort-submodule-page.component').then(
            m => m.CohortSubmodulePageComponent,
          ),
        data: {
          title: 'Solicitudes Pendientes',
          description: 'Gestión de excepciones e inscripciones de alumnos fuera de padrón.',
        },
      },
      {
        path: 'attendance',
        loadComponent: () =>
          import('./pages/cohort-submodule-page/cohort-submodule-page.component').then(
            m => m.CohortSubmodulePageComponent,
          ),
        data: {
          title: 'Asistencias',
          description: 'Registro y seguimiento de asistencias a clase.',
        },
      },
      {
        path: 'grades',
        loadComponent: () =>
          import('./pages/cohort-submodule-page/cohort-submodule-page.component').then(
            m => m.CohortSubmodulePageComponent,
          ),
        data: {
          title: 'Calificaciones',
          description: 'Libro de calificaciones y evaluaciones de la cursada.',
        },
      },
      {
        path: 'settings',
        loadComponent: () =>
          import('./pages/cohort-submodule-page/cohort-submodule-page.component').then(
            m => m.CohortSubmodulePageComponent,
          ),
        data: {
          title: 'Configuración',
          description: 'Parámetros y configuración de la cohorte.',
        },
      },
    ],
  },
];
