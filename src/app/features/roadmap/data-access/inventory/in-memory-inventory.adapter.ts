import { Injectable } from '@angular/core';
import { delay, Observable, of, throwError } from 'rxjs';

import { InventoryDataPort } from './inventory-data.port';
import type { EquipResult, InventoryItemView, InventoryView } from './inventory.models';
import { inventorySeed } from '../mocks/inventory.seed';

const LS_KEY = 'inventory-mock-v1';
/** Simulated Accounting latency, same as the badges/bank in-memory adapters. */
const LATENCY_MS = 300;

/**
 * Implementation of {@link InventoryDataPort} for Phases 0-2 (T-35.4).
 *
 * Starts from {@link inventorySeed}, mutates in memory on equip/unequip and
 * persists to localStorage so a reload keeps the equipped item — same shape as
 * `InMemoryBadgesAdapter`.
 *
 * ASSUMPTIONS, all of them pending the frozen T-35.2:
 * - Several items can be equipped at once. `reservedLives` is documented on the
 *   backend as the lives "retenidas por intentos abiertos" (plural), and the life
 *   check is per item, so a fixed single slot would make `freeLives` unable to
 *   reach 0 and `NO_FREE_LIVES` unreachable.
 * - `currentLives` is the total the student owns and never moves. Equipping moves
 *   one life from `freeLives` to `reservedLives`; unequipping moves it back.
 *   A life is held, not spent, by equipping.
 * - `remainingUses` is NOT touched by equip/unequip. It counts the challenge
 *   attempts the item grants, not the act of equipping it. Whether the real
 *   command decrements it is part of the unconfirmed T-35.2 body.
 * - An id that is not in the inventory is rejected as `NOT_OWNED` instead of
 *   returning empty, which is what the "Ítem ajeno rechazado" scenario requires.
 */
@Injectable()
export class InMemoryInventoryAdapter extends InventoryDataPort {
  private view: InventoryView = this.load();

  getInventory(courseId: string): Observable<InventoryView> {
    // The course/student are echoed back, as the real endpoint does.
    this.view = { ...this.view, courseId };
    return of(structuredClone(this.view)).pipe(delay(LATENCY_MS));
  }

  equip(_courseId: string, itemInstanceId: string): Observable<EquipResult> {
    const item = this.find(itemInstanceId);
    if (!item) {
      return this.reject(itemInstanceId, 'NOT_OWNED', 'AVAILABLE');
    }
    if (item.status === 'EQUIPPED') {
      return this.result(itemInstanceId, false, 'ALREADY_EQUIPPED');
    }
    if (item.remainingUses <= 0) {
      return this.result(itemInstanceId, false, 'NO_USES_LEFT');
    }
    if (this.view.freeLives <= 0) {
      return this.result(itemInstanceId, false, 'NO_FREE_LIVES');
    }

    // Several items can be equipped, so this simply reserves one more life.
    this.view = {
      ...this.view,
      freeLives: this.view.freeLives - 1,
      reservedLives: this.view.reservedLives + 1,
    };
    this.setStatus(itemInstanceId, 'EQUIPPED');
    return this.result(itemInstanceId, true, null);
  }

  unequip(_courseId: string, itemInstanceId: string): Observable<EquipResult> {
    const item = this.find(itemInstanceId);
    if (!item) {
      return this.reject(itemInstanceId, 'NOT_OWNED', 'AVAILABLE');
    }
    if (item.status !== 'EQUIPPED') {
      return this.result(itemInstanceId, false, 'NOTHING_EQUIPPED');
    }

    this.view = {
      ...this.view,
      freeLives: this.view.freeLives + 1,
      reservedLives: Math.max(0, this.view.reservedLives - 1),
    };
    this.setStatus(itemInstanceId, 'AVAILABLE');
    return this.result(itemInstanceId, true, null);
  }

  /**
   * Test/demo hook for the "Degradación con aviso" scenario of T-35.5: forces the
   * view into the stale branch that the real endpoint produces when Accounting
   * does not answer. Not part of {@link InventoryDataPort}.
   */
  degrade(notice: string): void {
    this.view = { ...this.view, stale: true, notice };
    this.save();
  }

  private find(itemInstanceId: string): InventoryItemView | undefined {
    return this.view.items.find(i => i.itemInstanceId === itemInstanceId);
  }

  private setStatus(itemInstanceId: string, status: InventoryItemView['status']): void {
    this.view = {
      ...this.view,
      items: this.view.items.map(i => (i.itemInstanceId === itemInstanceId ? { ...i, status } : i)),
    };
    this.save();
  }

  private result(
    itemInstanceId: string,
    ok: boolean,
    reason: EquipResult['reason'],
  ): Observable<EquipResult> {
    this.save();
    return of({
      ok,
      itemInstanceId,
      status: this.find(itemInstanceId)?.status ?? 'AVAILABLE',
      currentLives: this.view.currentLives,
      freeLives: this.view.freeLives,
      reason,
    }).pipe(delay(LATENCY_MS));
  }

  /** An id the student does not own is an error, not a silent no-op. */
  private reject(
    itemInstanceId: string,
    reason: EquipResult['reason'],
    status: EquipResult['status'],
  ): Observable<EquipResult> {
    return throwError(() =>
      Object.assign(new Error(`inventory: ${reason} (${itemInstanceId})`), {
        reason,
        status,
      }),
    );
  }

  private load(): InventoryView {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      try {
        return JSON.parse(raw) as InventoryView;
      } catch {
        localStorage.removeItem(LS_KEY);
      }
    }
    return inventorySeed('', '');
  }

  private save(): void {
    localStorage.setItem(LS_KEY, JSON.stringify(this.view));
  }
}
