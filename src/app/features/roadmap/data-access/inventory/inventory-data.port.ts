import { Observable } from 'rxjs';

import { EquipResult, InventoryView } from './inventory.models';

/**
 * Single data gateway for the student inventory (HU-35, T-35.4) — same pattern as
 * {@link BadgesDataPort} and `RoadmapDataPort`.
 *
 * Switching implementation is one line in `roadmap.providers.ts`:
 *   { provide: InventoryDataPort, useClass: InMemoryInventoryAdapter }  // → HttpInventoryAdapter
 *
 * NOTE: there is no `HttpInventoryAdapter` yet. T-35.2 (the equip command) is frozen
 * and T-35.1 has not been merged, so the equip/unequip half of this port has no
 * backend to talk to. The HTTP adapter must be added only once T-35.2 defines the
 * response body; until then only the in-memory implementation exists.
 */
export abstract class InventoryDataPort {
  /** GET /api/roadmap/courses/{courseId}/inventory */
  abstract getInventory(courseId: string): Observable<InventoryView>;

  /**
   * POST .../inventory/equip/{itemInstanceId} — PENDING CONTRACT (T-35.2, frozen).
   * Rejects an item the student does not own, matching the "Ítem ajeno rechazado"
   * scenario of T-35.5.
   */
  abstract equip(courseId: string, itemInstanceId: string): Observable<EquipResult>;

  /** POST .../inventory/unequip/{itemInstanceId} — PENDING CONTRACT (T-35.2, frozen). */
  abstract unequip(courseId: string, itemInstanceId: string): Observable<EquipResult>;
}
