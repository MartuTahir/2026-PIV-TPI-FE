import type { Provider } from '@angular/core';

import { RankingDataPort } from './data-access/ranking-data.port';
import { HttpRankingAdapter } from './data-access/ranking-http/http-ranking.adapter';

/**
 * Providers of the ranking. The data port points at the real backend (`HttpRankingAdapter`,
 * T-24.4). `InMemoryRankingAdapter` stays as the fixture for specs and offline demos.
 */
export const RANKING_PROVIDERS: Provider[] = [
  { provide: RankingDataPort, useClass: HttpRankingAdapter },
];
