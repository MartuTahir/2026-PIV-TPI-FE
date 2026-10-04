import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Observable } from 'rxjs';

import { GenericButton, GenericCallout, GenericSpinner } from '@2026-p4-fe/ui';

import { InventoryDataPort } from '../../data-access/inventory/inventory-data.port';
import {
  EQUIP_BLOCKER_LABEL,
  type EquipRejectionReason,
  type EquipResult,
  type InventoryView,
} from '../../data-access/inventory/inventory.models';
import { SaveFeedbackService } from '../../data-access/feedback/save-feedback.service';
import { COURSE_SEED_ID } from '../../data-access/mocks/seed';
import { InventoryHudComponent } from '../../ui/inventory-hud/inventory-hud.component';

/**
 * Student inventory screen (T-35.4, HU-35). Container: owns the port call and
 * the three top-level states (loading / error / loaded) and delegates the rendered
 * view to `app-inventory-hud`, which owns the empty state because it owns the list.
 *
 * The four states follow the `marketplace` `inventory-page` scaffold, except that
 * "empty" moved into the HUD: splitting it would separate the empty branch from
 * the `@for` that renders the same collection.
 *
 * Reads `InventoryView` through {@link InventoryDataPort} only; it never touches
 * `HttpGenericService` directly.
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
      <app-inventory-hud
        [view]="v"
        [busyItemId]="busyItemId()"
        (equip)="equip($event)"
        (unequip)="unequip($event)"
        (refresh)="load()"
      />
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
  private readonly feedback = inject(SaveFeedbackService);

  private readonly _view = signal<InventoryView | undefined>(undefined);
  private readonly _failed = signal(false);

  /** Instance id of the command in flight, or null. */
  protected readonly busyItemId = signal<string | null>(null);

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

  protected equip(itemInstanceId: string): void {
    this.run(itemInstanceId, this.data.equip(COURSE_SEED_ID, itemInstanceId), 'Ítem equipado');
  }

  protected unequip(itemInstanceId: string): void {
    this.run(itemInstanceId, this.data.unequip(COURSE_SEED_ID, itemInstanceId), 'Ítem desequipado');
  }

  /**
   * Shared equip/unequip flow: clear the pending flag, surface the outcome through
   * `SaveFeedbackService` (rendered by `app-feedback-toast`) and re-read the view.
   * Feedback copy is Spanish; the reasons come from the adapter and are reused as-is.
   */
  private run(itemInstanceId: string, pending: Observable<EquipResult>, okMessage: string): void {
    this.busyItemId.set(itemInstanceId);
    pending.subscribe({
      next: () => {
        this.busyItemId.set(null);
        this.feedback.ok(okMessage);
        this.load();
      },
      error: (err: unknown) => {
        this.busyItemId.set(null);
        this.feedback.error(this.rejectionMessage(err));
        this.load();
      },
    });
  }

  private rejectionMessage(err: unknown): string {
    const reason = (err as { reason?: EquipRejectionReason } | null)?.reason;
    return reason && reason in EQUIP_BLOCKER_LABEL
      ? `No se pudo equipar: ${EQUIP_BLOCKER_LABEL[reason]}`
      : 'No se pudo equipar el ítem';
  }
}
