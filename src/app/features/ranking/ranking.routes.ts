import { Routes } from '@angular/router';

import { RankingPageComponent } from './pages/ranking-page/ranking-page.component';
import { RANKING_PROVIDERS } from './ranking.providers';

export const RANKING_ROUTES: Routes = [
  {
    path: '',
    providers: [...RANKING_PROVIDERS],
    children: [
      { path: '', component: RankingPageComponent },
      { path: ':courseId', component: RankingPageComponent },
    ],
  },
];
