import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';

import { permissionGuard } from '../../../core/guards/permission.guard';
import {
  organizationPathPrefix,
  scopeOrganizationPath,
} from '../../../core/organization/organization-route.util';
import { PermissionsService } from '../../../core/services/permissions.service';

/** The teacher panel of the Backoffice, which shows a course by its id. */
const BACKOFFICE_TEACHER_PANEL = '/admin/reports/teacher';

/** Path of the course tab, after the id of the course. */
const COURSE_TAB = 'teacher-panel';

/** The policy of the tab itself: the course staff only, anyone else to their dashboard. */
const courseTabGuard = permissionGuard('viewCourseTeacherPanel');

/**
 * Opens the course tab of the teacher panel to the staff of the course (`viewCourseTeacherPanel`).
 * Whoever reads the panel from the Backoffice instead (`openTeacherPanel` and `viewTeacherPanel`,
 * never an ADMIN), following a link a professor shared, lands on the same course in the Backoffice
 * panel, with the organization prefix (`/o/:slug`) of the link kept, instead of being sent to the
 * dashboard with no way to it. Anyone else gets what `permissionGuard` gives.
 */
export const courseTeacherPanelGuard: CanMatchFn = (route, segments, currentSnapshot) => {
  const permissions = inject(PermissionsService);
  const readsBackofficePanel =
    permissions.can('openTeacherPanel') && permissions.can('viewTeacherPanel');
  if (permissions.can('viewCourseTeacherPanel') || !readsBackofficePanel) {
    return courseTabGuard(route, segments, currentSnapshot);
  }
  const router = inject(Router);
  const navigation = router.currentNavigation();
  const attempted = navigation?.finalUrl ?? navigation?.initialUrl;
  const url = attempted ? router.serializeUrl(attempted) : router.url;
  const path = router.parseUrl(url).root.children['primary']?.segments.map(s => s.path) ?? [];
  // The id of the course is the segment just before the tab: `/courses/:cohortId/teacher-panel`.
  const tab = path.lastIndexOf(COURSE_TAB);
  const cohortId = tab > 0 ? path[tab - 1] : undefined;
  const target = cohortId
    ? `${BACKOFFICE_TEACHER_PANEL}/${encodeURIComponent(cohortId)}`
    : BACKOFFICE_TEACHER_PANEL;
  return router.parseUrl(scopeOrganizationPath(organizationPathPrefix(url), target));
};
