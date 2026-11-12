import { inject } from '@angular/core';
import { Routes } from '@angular/router';

import { I18nPort } from '../../core/i18n';

export const HELP_ROUTES: Routes = [
  {
    path: '',
    title: () => inject(I18nPort).t('helpCenter.title'),
    loadComponent: () =>
      import('./pages/help-center-page/help-center-page.component').then(
        m => m.HelpCenterPageComponent,
      ),
  },
  {
    path: 'search-and-browse-posts',
    title: () => inject(I18nPort).t('helpCenter.title'),
    loadComponent: () =>
      import('./pages/help-guide-page/help-guide-page.component').then(
        m => m.HelpGuidePageComponent,
      ),
  },
  {
    path: 'ask-question-and-attach-files',
    title: () => inject(I18nPort).t('helpCenter.title'),
    loadComponent: () =>
      import('./pages/help-guide-page/help-guide-page.component').then(
        m => m.HelpGuidePageComponent,
      ),
  },
  {
    path: 'answer-comment-vote-and-accept',
    title: () => inject(I18nPort).t('helpCenter.title'),
    loadComponent: () =>
      import('./pages/help-guide-page/help-guide-page.component').then(
        m => m.HelpGuidePageComponent,
      ),
  },
  {
    path: 'report-inappropriate-content',
    title: () => inject(I18nPort).t('helpCenter.title'),
    loadComponent: () =>
      import('./pages/help-guide-page/help-guide-page.component').then(
        m => m.HelpGuidePageComponent,
      ),
  },
];
