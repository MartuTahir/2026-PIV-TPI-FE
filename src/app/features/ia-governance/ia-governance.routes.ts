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
  {
    path: 'alerts',
    title: () => inject(I18nPort).t('breadcrumb.iaAlerts'),
    loadComponent: () =>
      import('./pages/governance-alerts-page/governance-alerts-page.component').then(
        m => m.GovernanceAlertsPageComponent,
      ),
  },
  {
    path: 'calibration/:courseId',
    title: () => inject(I18nPort).t('breadcrumb.iaCalibration'),
    loadComponent: () =>
      import('./pages/course-calibration-page/course-calibration-page.component').then(
        m => m.CourseCalibrationPageComponent,
      ),
  },
  { path: '', redirectTo: 'alerts', pathMatch: 'full' },
];
