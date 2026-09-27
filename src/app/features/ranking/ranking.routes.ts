import { Routes } from '@angular/router';

import { InMemoryRoadmapAdapter } from '../roadmap/data-access/roadmap/in-memory-roadmap.adapter';
import { RoadmapDataPort } from '../roadmap/data-access/roadmap/roadmap-data.port';
import { RankingPageComponent } from './pages/ranking-page/ranking-page.component';
import { RANKING_PROVIDERS } from './ranking.providers';

export const RANKING_ROUTES: Routes = [
  {
    path: '',
    // The in-memory ranking is derived from the roadmap progress, so it also needs that port.
    providers: [
      ...RANKING_PROVIDERS,
      { provide: RoadmapDataPort, useClass: InMemoryRoadmapAdapter },
    ],
    children: [
      { path: '', component: RankingPageComponent },
      { path: ':courseId', component: RankingPageComponent },
    ],
  },
];
