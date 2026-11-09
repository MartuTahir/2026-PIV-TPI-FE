import { inject } from '@angular/core';
import { RedirectFunction, Router, Routes } from '@angular/router';

import { permissionGuard } from '../../../../core/guards/permission.guard';
import {
  organizationPathPrefix,
  scopeOrganizationPath,
} from '../../../../core/organization/organization-route.util';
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
/**
 * Where an old link to the panel of a course (`reports/teacher/:courseId`) lands: the tab of that
 * course, inside the organization of the URL (`/o/:slug`) when there is one, with its query
 * (`?risk=RED`) and fragment kept.
 */
const courseTabRedirect: RedirectFunction = ({ params, queryParams, fragment }) => {
  const router = inject(Router);
  const navigation = router.currentNavigation();
  const url = navigation ? router.serializeUrl(navigation.extractedUrl) : router.url;
  const courses = scopeOrganizationPath(organizationPathPrefix(url), '/courses');
  return router.createUrlTree([courses, params['courseId'], 'teacher-panel'], {
    queryParams,
    fragment: fragment ?? undefined,
  });
};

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
        // No guard here: Angular runs a redirect before any guard and rejects both together
<<<<<<< HEAD
        // (NG04014). The tab it leads to asks for `viewTeacherPanel` and the teaching membership.
=======
        // (NG04014). The tab it leads to asks for `viewCourseTeacherPanel` and the teaching
        // membership.
>>>>>>> origin/develop
        path: ':courseId',
        redirectTo: courseTabRedirect,
      },
    ],
  },
];
