import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericButton, GenericCallout, GenericSpinner } from '@2026-p4-fe/ui';

import { InventoryDataPort } from '../../data-access/inventory/inventory-data.port';
import type { InventoryView } from '../../data-access/inventory/inventory.models';
import { COURSE_SEED_ID } from '../../data-access/mocks/seed';
import { InventoryHudComponent } from '../../ui/inventory-hud/inventory-hud.component';

/**
 * Student inventory screen (T-40.3, HU-40). Container: owns the port call and
 * the three top-level states (loading / error / loaded) and delegates the rendered
 * view to `app-inventory-hud`, which owns the empty state because it owns the list.
 *
 * Read-only: Roadmap never equips or unequips, so the screen only calls
 * {@link InventoryDataPort.getInventory} and exposes a manual refresh.
 */
@Component({
  selector: 'app-my-inventory-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, GenericButton, GenericCallout, GenericSpinner, InventoryHudComponent],
  template: `
    <div class="bar">
      <h2 class="bar-title title-font">INVENTARIO</h2>
      <generic-button variant="ghost" size="sm" routerLink="/roadmap/student">
        ◀ Volver
      </generic-button>
    </div>

    @if (loading()) {
      <generic-spinner label="Cargando inventario..." />
    } @else if (failed()) {
      <generic-callout tone="red" title="Error">
        <p>No se pudo cargar el inventario.</p>
        <generic-button variant="ghost" size="sm" (click)="load()">Reintentar</generic-button>
      </generic-callout>
    } @else if (view(); as v) {
      <app-inventory-hud [view]="v" (refresh)="load()" />
    }
  `,
  styles: `
    :host {
      display: block;
      padding: 1.5rem;
    }
    .bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      margin-bottom: 1.5rem;
    }
    .bar-title {
      font-size: 0.875rem;
      letter-spacing: 0.05em;
    }
  `,
})
export class MyInventoryPageComponent {
  private readonly data = inject(InventoryDataPort);

  private readonly _view = signal<InventoryView | undefined>(undefined);
  private readonly _failed = signal(false);

  protected readonly loading = computed(() => this._view() === undefined && !this._failed());
  protected readonly failed = computed(() => this._failed());
  protected readonly view = computed(() => this._view());

  constructor() {
    this.load();
  }

  protected load(): void {
    this._failed.set(false);
    this.data.getInventory(COURSE_SEED_ID).subscribe({
      next: view => this._view.set(view),
      error: () => {
        this._view.set(undefined);
        this._failed.set(true);
      },
    });
  }
}
