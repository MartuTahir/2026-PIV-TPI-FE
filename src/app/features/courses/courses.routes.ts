import { Routes } from '@angular/router';

import { cohortProfessorGuard } from './data-access/cohort-professor.guard';
import { CohortGeneralPageComponent } from './pages/cohort-general-page/cohort-general-page.component';
import { CohortLayoutPageComponent } from './pages/cohort-layout-page/cohort-layout-page.component';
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
      { path: '', pathMatch: 'full', redirectTo: 'general' },
      { path: 'general', component: CohortGeneralPageComponent },
      {
        path: 'sections',
        loadComponent: () =>
          import('./pages/cohort-sections-page/cohort-sections-page.component').then(
            m => m.CohortSectionsPageComponent,
          ),
      },
      {
        path: 'sections/:sectionId',
        loadComponent: () =>
          import('./pages/cohort-section-detail-page/cohort-section-detail-page.component').then(
            m => m.CohortSectionDetailPageComponent,
          ),
      },
      {
        path: 'roster',
        loadComponent: () =>
          import('./pages/cohort-submodule-page/cohort-submodule-page.component').then(
            m => m.CohortSubmodulePageComponent,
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
