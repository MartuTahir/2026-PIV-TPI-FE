import { Routes } from '@angular/router';
import { RankingPageComponent } from './pages/ranking-page/ranking-page.component';

export const RANKING_ROUTES: Routes = [
  { path: ':courseId', component: RankingPageComponent }
];