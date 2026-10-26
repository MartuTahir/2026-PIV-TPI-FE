import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { I18nPort } from '../../core/i18n';

/**
 * AI-governance console (G02 HU2/6, T06).
 *
 * The paths are an external contract: notifications-service stamps
 * `/admin/ia-governance/calibration/{courseId}` into every alert it emits, so
 * renaming them silently breaks alerts already stored in the database.
 * Migrating one means pointing the new path at the same component first and
 * coordinating the removal with the backend team.
 */
export const IA_GOVERNANCE_ROUTES: Routes = [
  // The calibration screen is for the professor as well as the ADMIN, so it hangs from no
  // Backoffice group. The alerts list was removed: alerts reach everyone as notifications, so an
  // old link to it (stored in alerts already sent) opens the notifications instead.
  {
    path: '',
    children: [
      { path: 'alerts', redirectTo: '/notifications', pathMatch: 'full' },
      {
        path: 'calibration/:courseId',
        title: () => inject(I18nPort).t('breadcrumb.iaCalibration'),
        loadComponent: () =>
          import('./pages/course-calibration-page/course-calibration-page.component').then(
            m => m.CourseCalibrationPageComponent,
          ),
      },
      { path: '', redirectTo: '/notifications', pathMatch: 'full' },
    ],
  },
];
