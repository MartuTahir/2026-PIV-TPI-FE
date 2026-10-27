import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { RegionalFormatService } from '../../../../core/format';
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
  templateUrl: './inventory-hud.component.html',
  styleUrl: './inventory-hud.component.css',
})
export class InventoryHudComponent {
  readonly view = input.required<InventoryView>();

  /** Re-read the inventory, offered inside the stale notice. */
  readonly refresh = output<void>();

  protected readonly maxLives = MAX_LIVES;

  private readonly regional = inject(RegionalFormatService);

  /**
   * When Accounting last answered, with the system format and time zone (HU-16 CA3): the stale notice tells how
   * old the data is in words, not as the raw ISO instant the backend sends.
   */
  protected readonly lastReadAt = computed(() => {
    const raw = this.view().retrievedAt;
    return this.regional.dateTime(raw);
  });
}
