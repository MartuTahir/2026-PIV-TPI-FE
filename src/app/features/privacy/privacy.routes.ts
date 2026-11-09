import { inject } from '@angular/core';
import { Routes } from '@angular/router';

import { permissionGuard } from '../../core/guards/permission.guard';
import { I18nPort } from '../../core/i18n';

/**
 * Privacy routes of the signed-in shell. The consoles live in their own areas (`/admin/privacy`,
 * `/platform/privacy`); here is only what teaching staff reach: registering a request received in
 * writing. Rights of the person themselves are in the profile ("My data and privacy").
 */
export const PRIVACY_ROUTES: Routes = [
  {
    path: 'intake',
    title: () => inject(I18nPort).t('privacy.intake.title'),
    canMatch: [permissionGuard('intakeDataRequests')],
    loadComponent: () =>
      import('./pages/staff-intake/staff-intake-page.component').then(
        m => m.StaffIntakePageComponent,
      ),
  },
];
