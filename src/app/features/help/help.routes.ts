import { inject } from '@angular/core';
import { Routes } from '@angular/router';

import { I18nPort } from '../../core/i18n';
import { withI18n } from '../../core/i18n/with-i18n';

export const HELP_ROUTES: Routes = [
  {
    path: '',
    title: () => inject(I18nPort).t('helpCenter.title'),
    loadComponent: withI18n(['admin', 'challenge-create', 'courses', 'help'], () =>
      import('./pages/help-center-page/help-center-page.component').then(
        m => m.HelpCenterPageComponent,
      ),
    ),
  },
];
