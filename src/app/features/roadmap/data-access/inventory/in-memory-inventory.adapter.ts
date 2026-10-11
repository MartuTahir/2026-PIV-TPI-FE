import { Injectable } from '@angular/core';
import { delay, Observable, of, throwError } from 'rxjs';

import { InventoryDataPort } from './inventory-data.port';
import type { InventoryView } from './inventory.models';
import { inventorySeed } from '../mocks/inventory.seed';

/** Simulated Accounting latency, same as the badges/bank in-memory adapters. */
const LATENCY_MS = 300;

/**
 * In-memory read-only adapter for development/tests (T-40.3).
 *
 * Serves {@link inventorySeed} and never mutates it: the inventory view is read-only,
 * so there is no command to apply and nothing to persist between reloads.
 */
@Injectable()
export class InMemoryInventoryAdapter extends InventoryDataPort {
  private view: InventoryView = inventorySeed('demo-student', 'course-demo');

  getInventory(_courseId: string): Observable<InventoryView> {
    return of(structuredClone(this.view)).pipe(delay(LATENCY_MS));
  }

  /**
   * Test/demo hook for degradation scenarios. Not part of {@link InventoryDataPort}.
   */
  degrade(notice?: string): Observable<InventoryView> {
    this.view = {
      ...this.view,
      stale: true,
      notice: notice ?? null,
      retrievedAt: new Date().toISOString(),
    };
    return of(structuredClone(this.view)).pipe(delay(LATENCY_MS));
  }

  /** Test/demo hook for the hard-failure branch. Not part of {@link InventoryDataPort}. */
  degradeError(notice?: string): Observable<never> {
    return throwError(() => new Error(notice ?? 'Inventory unavailable'));
  }
}
