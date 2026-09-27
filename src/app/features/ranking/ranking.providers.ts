import type { Provider } from '@angular/core';

import { InMemoryRankingAdapter } from './data-access/in-memory-ranking.adapter';
import { RankingDataPort } from './data-access/ranking-data.port';

/**
 * Providers of the ranking. The data port is bound to its in-memory adapter for now; switch the
 * `useClass` to the HTTP adapter when the back end exists.
 */
export const RANKING_PROVIDERS: Provider[] = [
  { provide: RankingDataPort, useClass: InMemoryRankingAdapter },
];
