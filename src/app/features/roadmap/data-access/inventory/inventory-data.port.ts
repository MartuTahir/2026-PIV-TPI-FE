import { Observable } from 'rxjs';

import { InventoryView } from './inventory.models';

/**
 * Single data gateway for the student inventory (HU-40, T-40.3) — read-only.
 * Same pattern as {@link BadgesDataPort} and `RoadmapDataPort`.
 *
 * Switching implementation is one line in `roadmap.providers.ts`:
 *   { provide: InventoryDataPort, useClass: InMemoryInventoryAdapter }  // → HttpInventoryAdapter
 */
export abstract class InventoryDataPort {
  /** GET /api/roadmap/courses/{courseId}/inventory */
  abstract getInventory(courseId: string): Observable<InventoryView>;
}
