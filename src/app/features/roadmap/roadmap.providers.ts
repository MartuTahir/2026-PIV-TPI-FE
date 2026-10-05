import type { Provider } from '@angular/core';

import { BadgesDataPort } from './data-access/badges/badges-data.port';
import { InMemoryBadgesAdapter } from './data-access/badges/in-memory-badges.adapter';
import { BankDataPort } from './data-access/bank/bank-data.port';
import { InMemoryBankAdapter } from './data-access/bank/in-memory-bank.adapter';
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
 * `RoadmapDataPort` points at the real backend (`HttpRoadmapAdapter`, phase 6): the
 * gateway contract fix (PR #35) and the legacy Educa model removal (PR #36) already
 * landed, so this is wired against `tpi-roadmap`'s actual `/api/roadmap` contract.
 * Badges and Bank stay on their in-memory adapters — swap their `useClass` the same
 * way once those backends exist. Inventory already reads from the real endpoint.
 *
 * `RoadmapStore` is listed here on purpose: it depends on the ports,
 * so it must be instantiated by this route injector and not by the root one.
 */
export const ROADMAP_PROVIDERS: Provider[] = [
  { provide: RoadmapDataPort, useClass: HttpRoadmapAdapter },
  ...RANKING_PROVIDERS,
  // No catalog endpoint yet (only the earned-badges one is planned in 06-contrato-api.md).
  { provide: BadgesDataPort, useClass: InMemoryBadgesAdapter },
  // Inventory (HU-40, T-40.3): read-only view of the Accounting inventory through
  // GET /api/roadmap/courses/{courseId}/inventory. Roadmap never equips or unequips,
  // so there is nothing else to wire.
  { provide: InventoryDataPort, useClass: HttpInventoryAdapter },
  // Bank (Topic 08): coins, XP and lives as the source of truth. Mock with a 30s cache and
  // degradation to unavailable if the "service" fails.
  { provide: BankDataPort, useClass: InMemoryBankAdapter },
  RoadmapStore,
];
