import type { Provider } from '@angular/core';

import { BadgesDataPort } from './data-access/badges/badges-data.port';
import { HttpBadgesAdapter } from './data-access/badges-http/http-badges.adapter';
import { BankDataPort } from './data-access/bank/bank-data.port';
import { InMemoryBankAdapter } from './data-access/bank/in-memory-bank.adapter';
import { ChallengePoolDataPort } from './data-access/challenge-pool/challenge-pool-data.port';
import { ChallengePoolStore } from './data-access/challenge-pool/challenge-pool.store';
import { HttpChallengePoolAdapter } from './data-access/challenge-pool/http-challenge-pool.adapter';
import { InventoryDataPort } from './data-access/inventory/inventory-data.port';
import { HttpInventoryAdapter } from './data-access/inventory/inventory-http.adapter';
import { HttpRoadmapAdapter } from './data-access/roadmap-http/http-roadmap.adapter';
import { RoadmapDataPort } from './data-access/roadmap/roadmap-data.port';
import { RoadmapStore } from './data-access/roadmap/roadmap.store';
import { RANKING_PROVIDERS } from '../ranking/ranking.providers';

/**
 * Providers scoped to the roadmap feature (registered on the parent route, so the app
 * config does not need to know about them).
 *
 * `RoadmapDataPort` points at the real backend (`HttpRoadmapAdapter`, phase 6): wired
 * against `tpi-roadmap`'s actual `/api/roadmap` contract.
 *
 * `BadgesDataPort` points at `HttpBadgesAdapter` (HU-20, T-20.4) against `tpi-roadmap`'s
 * `/courses/{courseId}/badges` endpoints.
 *
 * `ChallengePoolDataPort` points at `HttpChallengePoolAdapter` (HU-47) against
 * `tpi-roadmap`'s `/courses/{courseId}/challenge-pool` endpoint.
 *
 * `InventoryDataPort` already reads from the real endpoint (HU-40, T-40.3):
 * `HttpInventoryAdapter` against `tpi-roadmap`'s GET `/courses/{courseId}/inventory`.
 *
 * Bank stays on its in-memory adapter until its backend exists.
 *
 * `RoadmapStore` and `ChallengePoolStore` are listed here on purpose: they depend on the ports,
 * so they must be instantiated by this route injector and not by the root one.
 */
export const ROADMAP_PROVIDERS: Provider[] = [
  { provide: RoadmapDataPort, useClass: HttpRoadmapAdapter },
  ...RANKING_PROVIDERS,
  // Badges catalog (T-20.4): wired to HttpBadgesAdapter against tpi-roadmap (/api/roadmap/courses/{courseId}/badges).
  { provide: BadgesDataPort, useClass: HttpBadgesAdapter },
  // Motor challenge pool (HU-47): challenges of each modality a node can link to.
  { provide: ChallengePoolDataPort, useClass: HttpChallengePoolAdapter },
  // Inventory (HU-40, T-40.3): read-only view of the Accounting inventory through
  // GET /api/roadmap/courses/{courseId}/inventory. Roadmap never equips or unequips,
  // so there is nothing else to wire.
  { provide: InventoryDataPort, useClass: HttpInventoryAdapter },
  // Bank (Topic 08): coins, XP and lives as the source of truth. Mock with a 30s cache and
  // degradation to unavailable if the "service" fails.
  { provide: BankDataPort, useClass: InMemoryBankAdapter },
  RoadmapStore,
  ChallengePoolStore,
];
