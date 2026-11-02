import { Routes } from '@angular/router';

import { permissionGuard } from '../../../../core/guards/permission.guard';
import { BackofficeStatusService } from '../07-admin-dashboard-shell/data-access/backoffice-status.service';

/**
 * The teacher panel for an account outside the Backoffice (a PROFESSOR), at the same paths the
 * Backoffice uses for its staff: `reports/teacher` asks for a course and `reports/teacher/:courseId`
 * shows it. The guards are the ones of `admin.routes`. The Backoffice shell is not here, so the
 * service the page reads from it is provided by this route; it only reads what the account may see
 * (the alerts and the live freshness are staff-only), so a PROFESSOR triggers no extra request.
 */
export const TEACHER_PANEL_ROUTES: Routes = [
  {
    path: '',
    providers: [BackofficeStatusService],
    children: [
      {
        path: '',
        canMatch: [permissionGuard('openTeacherPanel')],
        loadComponent: () =>
          import('./pages/teacher-panel-page/teacher-panel-page.component').then(
            m => m.TeacherPanelPageComponent,
          ),
      },
      {
        path: ':courseId',
        canMatch: [permissionGuard('viewTeacherPanel')],
        loadComponent: () =>
          import('./pages/teacher-panel-page/teacher-panel-page.component').then(
            m => m.TeacherPanelPageComponent,
          ),
      },
    ],
  },
];
