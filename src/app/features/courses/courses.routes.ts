import { Routes } from '@angular/router';

import { cohortMembershipGuard } from './data-access/cohort-membership.guard';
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
    path: 'access-denied',
    loadComponent: () =>
      import('./pages/access-denied-page/access-denied-page.component').then(
        m => m.AccessDeniedPageComponent,
      ),
  },
  { path: 'import', redirectTo: '' },
  {
    path: ':courseId/trades/:tradeItemId',
    loadComponent: () =>
      import('../marketplace/pages/offer-detail-page/offer-detail-page.component').then(
        m => m.OfferDetailPageComponent,
      ),
  },
  {
    path: ':cohortId',
    component: CohortLayoutPageComponent,
    canActivate: [cohortMembershipGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'general' },
      {
        path: 'general/sections/:sectionId/settings',
        canActivate: [cohortProfessorGuard],
        loadComponent: () =>
          import('./pages/section-settings-page/section-settings-page.component').then(
            m => m.SectionSettingsPageComponent,
          ),
      },
      { path: 'general', component: CohortGeneralPageComponent },
      { path: 'sections', pathMatch: 'full', redirectTo: 'general' },
      {
        path: 'sections/:sectionId',
        loadComponent: () =>
          import('./pages/cohort-section-detail-page/cohort-section-detail-page.component').then(
            m => m.CohortSectionDetailPageComponent,
          ),
      },
      {
        path: 'roster',
        canActivate: [cohortProfessorGuard],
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
        path: 'import',
        canActivate: [cohortProfessorGuard],
        loadComponent: () =>
          import('./pages/csv-import-page/csv-import-page.component').then(
            m => m.CsvImportPageComponent,
          ),
        data: {
          title: 'Importar padrón CSV',
          description: 'Carga masiva de alumnos matriculados mediante archivo CSV.',
        },
      },
      {
        path: 'pending-requests',
        canActivate: [cohortProfessorGuard],
        loadComponent: () =>
          import('./pages/pending-requests-page/pending-requests-page.component').then(
            m => m.PendingRequestsPageComponent,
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
        path: 'groups',
        loadComponent: () =>
          import('./pages/cohort-groups-page/cohort-groups-page.component').then(
            m => m.CohortGroupsPageComponent,
          ),
        data: {
          title: 'Grupos',
          description: 'Creación de grupos y administración de sus estudiantes.',
        },
      },
      {
        path: 'settings',
        canActivate: [cohortProfessorGuard],
        loadComponent: () =>
          import('./pages/cohort-settings-page/cohort-settings-page.component').then(
            m => m.CohortSettingsPageComponent,
          ),
      },
    ],
  },
];
