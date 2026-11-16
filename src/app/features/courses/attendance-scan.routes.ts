import { Routes } from '@angular/router';
import { withI18n } from '../../core/i18n/with-i18n';

/**
 * The page a student lands on after scanning the projected QR. It lives outside the cohort layout
 * and outside the authenticated shell: the scan must work before the student has a session, and
 * the page itself sends them to login and back.
 */
export const ATTENDANCE_SCAN_ROUTES: Routes = [
  {
    path: 'scan',
    loadComponent: withI18n(['courses'], () =>
      import('./pages/attendance/attendance-scan-page/attendance-scan-page.component').then(
        m => m.AttendanceScanPageComponent,
      ),
    ),
  },
];
