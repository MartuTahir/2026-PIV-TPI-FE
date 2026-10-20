import { inject } from '@angular/core';
import { Routes } from '@angular/router';

import { I18nPort } from '../../core/i18n';

import { NotificationsPageComponent } from './pages/notifications-page/notifications-page.component';

export const NOTIFICATIONS_ROUTES: Routes = [
  {
    path: '',
    title: () => inject(I18nPort).t('notifications.title'),
    component: NotificationsPageComponent,
  },
];
