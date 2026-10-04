import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericButton, GenericCallout, GenericEmptyState } from '@2026-p4-fe/ui';

import { MAX_LIVES } from '../../data-access/mocks/inventory.seed';
import type { InventoryView } from '../../data-access/inventory/inventory.models';
import { InventoryItemCardComponent } from '../inventory-item-card/inventory-item-card.component';
import { LivesComponent } from '../lives/lives.component';

/**
 * Inventory HUD (T-35.4): the student's lives and owned items, with the equip action.
 *
 * Presentational: it receives a whole {@link InventoryView} and only reports
 * intents. Loading and error states belong to the container page, which owns the
 * port call; this component renders the four data branches of a loaded view.
 *
 * Reuses `app-lives` for the hearts rather than drawing them again, per the
 * "do not duplicate base UI" rule of `AGENTS.md`.
 */
@Component({
  selector: 'app-inventory-hud',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    InventoryItemCardComponent,
    LivesComponent,
  ],
  template: `
    <header class="head">
      <h2 class="title title-font">MI INVENTARIO</h2>
      <div class="lives-block">
        <app-lives [current]="view().currentLives" [max]="maxLives" [size]="18" />
        <span class="lives-label ui-font">{{ view().currentLives }} de {{ maxLives }} vidas</span>
      </div>
    </header>

    <p class="tally ui-font">
      {{ view().freeLives }} libres · {{ view().reservedLives }} reservadas ·
      {{ view().availableBalance }} monedas
    </p>

    @if (view().stale) {
      <generic-callout class="stale" tone="gold" title="Datos desactualizados">
        <p>
          {{
            view().notice ?? 'Accounting no respondió; se muestra la última información conocida.'
          }}
        </p>
        <p class="stale-at ui-font">Última lectura: {{ view().retrievedAt }}</p>
        <generic-button variant="ghost" size="sm" (click)="refresh.emit()">
          volver a intentar
        </generic-button>
      </generic-callout>
    }

    @if (view().items.length === 0) {
      <generic-empty-state
        title="Todavía no tenés ítems"
        description="Los ítems se consiguen completando desafíos y se equipan desde acá."
      />
    } @else {
      <ul class="items">
        @for (item of view().items; track item.itemInstanceId) {
          <li>
            <app-inventory-item-card
              [item]="item"
              [freeLives]="view().freeLives"
              [busy]="busyItemId() === item.itemInstanceId"
              (equip)="equip.emit($event)"
              (unequip)="unequip.emit($event)"
            />
          </li>
        }
      </ul>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 1rem;
    }
    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 0.75rem;
    }
    .title {
      font-size: 0.875rem;
      letter-spacing: 0.05em;
    }
    .lives-block {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .lives-label {
      font-size: 0.75rem;
      opacity: 0.8;
    }
    .tally {
      margin: 0;
      font-size: 0.75rem;
      opacity: 0.7;
    }
    .stale {
      display: block;
    }
    .stale p {
      margin: 0 0 0.25rem;
      font-size: 0.875rem;
    }
    .stale-at {
      font-size: 0.625rem;
      opacity: 0.7;
    }
    .items {
      display: grid;
      gap: 0.75rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }
  `,
})
export class InventoryHudComponent {
  readonly view = input.required<InventoryView>();
  /** Instance id of the command in flight, so only its card shows a pending label. */
  readonly busyItemId = input<string | null>(null);

  /** Re-read the inventory, offered inside the stale notice. */
  readonly refresh = output<void>();
  readonly equip = output<string>();
  readonly unequip = output<string>();

  protected readonly maxLives = MAX_LIVES;
}
