import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericButton, GenericCallout, GenericSpinner } from '@2026-p4-fe/ui';

import { InventoryDataPort } from '../../data-access/inventory/inventory-data.port';
import {
  InventoryApiError,
  type InventoryErrorKind,
} from '../../data-access/inventory/inventory-error';
import type { InventoryView } from '../../data-access/inventory/inventory.models';
import { COURSE_SEED_ID } from '../../data-access/mocks/seed';
import { InventoryHudComponent } from '../../ui/inventory-hud/inventory-hud.component';

/** Title and body of each failure kind, plus whether a retry is worth offering. */
const ERROR_COPY: Record<InventoryErrorKind, { title: string; body: string; retryable: boolean }> =
  {
    'not-enrolled': {
      title: 'No estás inscripto en este curso',
      body: 'Por eso no hay inventario para mostrar. Si creés que es un error, avisale al profesor del curso.',
      retryable: false,
    },
    unavailable: {
      title: 'Inventario no disponible',
      body: 'El servicio de inventario no está respondiendo en este momento. Probá de nuevo en unos minutos.',
      retryable: true,
    },
    unknown: {
      title: 'No se pudo cargar el inventario',
      body: 'Volvé a intentar. Si el problema sigue, recargá la página.',
      retryable: true,
    },
  };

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
    } @else if (errorCopy(); as copy) {
      <generic-callout [tone]="copy.retryable ? 'red' : 'gold'" [title]="copy.title">
        <p>{{ copy.body }}</p>
        @if (copy.retryable) {
          <generic-button variant="ghost" size="sm" (click)="load()">Reintentar</generic-button>
        }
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
  private readonly _errorKind = signal<InventoryErrorKind | undefined>(undefined);

  protected readonly loading = computed(() => this._view() === undefined && !this._errorKind());
  protected readonly errorCopy = computed(() => {
    const kind = this._errorKind();
    return kind ? ERROR_COPY[kind] : undefined;
  });
  protected readonly view = computed(() => this._view());

  constructor() {
    this.load();
  }

  protected load(): void {
    this._errorKind.set(undefined);
    this.data.getInventory(COURSE_SEED_ID).subscribe({
      next: view => this._view.set(view),
      error: (error: unknown) => {
        this._view.set(undefined);
        this._errorKind.set(error instanceof InventoryApiError ? error.kind : 'unknown');
      },
    });
  }
}
