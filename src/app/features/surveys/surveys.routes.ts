import { inject } from '@angular/core';
import { Routes } from '@angular/router';

import { I18nPort } from '../../core/i18n';
import { SurveyListPageComponent } from './pages/survey-list-page/survey-list-page.component';
import { SurveyRespondPageComponent } from './pages/survey-respond-page/survey-respond-page.component';

export const SURVEYS_ROUTES: Routes = [
  {
    path: '',
    title: () => inject(I18nPort).t('navbar.items.surveys'),
    component: SurveyListPageComponent,
  },
  {
    path: ':surveyId',
    title: () => inject(I18nPort).t('breadcrumb.survey'),
    component: SurveyRespondPageComponent,
  },
];
