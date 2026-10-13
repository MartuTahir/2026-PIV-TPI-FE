import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { TPipe } from '../../../../core/i18n';
import { GenericButton, GenericCallout, GenericEmptyState } from '@2026-p4-fe/ui';

import { MAX_LIVES } from '../../data-access/mocks/inventory.seed';
import type { InventoryView } from '../../data-access/inventory/inventory.models';
import { InventoryItemCardComponent } from '../inventory-item-card/inventory-item-card.component';
import { LivesComponent } from '../lives/lives.component';

/**
 * Inventory HUD (T-40.3): the student's lives and owned items, read-only.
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
    TPipe,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    InventoryItemCardComponent,
    LivesComponent,
  ],
  template: `
    <header class="head">
      <h2 class="title title-font">{{ 'inventoryRm.title' | t }}</h2>
      <div class="lives-block">
        <app-lives [current]="view().currentLives" [max]="maxLives" [size]="18" />
        <span class="lives-label ui-font">
          {{ 'inventoryRm.lives' | t: { current: view().currentLives, max: maxLives } }}
        </span>
      </div>
    </header>

    <p class="tally ui-font">
      {{
        'inventoryRm.tally'
          | t
            : {
                free: view().freeLives,
                reserved: view().reservedLives,
                coins: view().availableBalance,
              }
      }}
    </p>

    @if (view().stale) {
      <generic-callout class="stale" tone="gold" [title]="'inventoryRm.staleTitle' | t">
        <p>
          {{ view().notice ?? ('inventoryRm.staleDefault' | t) }}
        </p>
        <p class="stale-at ui-font">
          {{ 'inventoryRm.lastRead' | t: { at: view().retrievedAt } }}
        </p>
        <generic-button variant="ghost" size="sm" (click)="refresh.emit()">
          {{ 'inventoryRm.retry' | t }}
        </generic-button>
      </generic-callout>
    }

    @if (view().items.length === 0) {
      <generic-empty-state
        [title]="'inventoryRm.emptyTitle' | t"
        [description]="'inventoryRm.emptyBody' | t"
      />
    } @else {
      <ul class="items">
        @for (item of view().items; track item.itemInstanceId) {
          <li>
            <app-inventory-item-card [item]="item" />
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

  /** Re-read the inventory, offered inside the stale notice. */
  readonly refresh = output<void>();

  protected readonly maxLives = MAX_LIVES;
}
