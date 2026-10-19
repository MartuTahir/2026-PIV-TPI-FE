import { Routes } from '@angular/router';

import { BadgesDataPort } from '../roadmap/data-access/badges/badges-data.port';
import { HttpBadgesAdapter } from '../roadmap/data-access/badges-http/http-badges.adapter';
import { HttpRoadmapAdapter } from '../roadmap/data-access/roadmap-http/http-roadmap.adapter';
import { RoadmapDataPort } from '../roadmap/data-access/roadmap/roadmap-data.port';
import { RankingPageComponent } from './pages/ranking-page/ranking-page.component';
import { RANKING_PROVIDERS } from './ranking.providers';

export const RANKING_ROUTES: Routes = [
  {
    path: '',
    providers: [
      ...RANKING_PROVIDERS,
      { provide: BadgesDataPort, useClass: HttpBadgesAdapter },
      { provide: RoadmapDataPort, useClass: HttpRoadmapAdapter },
    ],
    children: [
      { path: '', component: RankingPageComponent },
      { path: ':courseId', component: RankingPageComponent },
    ],
  },
];
