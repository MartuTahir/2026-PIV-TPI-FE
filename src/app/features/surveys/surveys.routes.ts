import { Routes } from '@angular/router';
import { SurveyListPageComponent } from './pages/survey-list-page/survey-list-page.component';
import { SurveyRespondPageComponent } from './pages/survey-respond-page/survey-respond-page.component';

export const SURVEYS_ROUTES: Routes = [
  { path: '', component: SurveyListPageComponent },
  { path: ':cohortId', component: SurveyRespondPageComponent },
];
