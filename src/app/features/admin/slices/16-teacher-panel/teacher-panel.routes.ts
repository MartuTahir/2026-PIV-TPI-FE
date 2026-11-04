import { Routes } from '@angular/router';

import { permissionGuard } from '../../../../core/guards/permission.guard';
import { BackofficeStatusService } from '../07-admin-dashboard-shell/data-access/backoffice-status.service';

/**
 * The teacher panel for an account outside the Backoffice (a PROFESSOR). Their panel lives in the
 * tab of each course (`courses/:cohortId/teacher-panel`, see `COHORT_TEACHER_PANEL_ROUTE`): the
 * Backoffice paths only lead there. `reports/teacher` asks for a course and opens it in its tab;
 * `reports/teacher/:courseId` (old links, the menu and the home of the professor) goes straight to
 * that tab. The Backoffice shell is not here, so the service the page reads from it is provided by
 * this route; it only reads what the account may see (the alerts and the live freshness are
 * staff-only), so a PROFESSOR triggers no extra request.
 */
export const TEACHER_PANEL_ROUTES: Routes = [
  {
    path: '',
    providers: [BackofficeStatusService],
    children: [
      {
        path: '',
        canMatch: [permissionGuard('openTeacherPanel')],
        data: { pickerOpensCourseTab: true },
        loadComponent: () =>
          import('./pages/teacher-panel-page/teacher-panel-page.component').then(
            m => m.TeacherPanelPageComponent,
          ),
      },
      {
        path: ':courseId',
        canMatch: [permissionGuard('viewTeacherPanel')],
        redirectTo: '/courses/:courseId/teacher-panel',
      },
    ],
  },
];
