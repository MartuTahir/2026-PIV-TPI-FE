import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { GenericButton, GenericCallout, GenericEmptyState } from '@2026-p4-fe/ui';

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

  /**
   * Maximum lives of the course, as Accounting reports it (PAR-12, set by Backoffice). `null`
   * while it is unknown: the HUD then shows the current lives without a maximum instead of
   * inventing one.
   */
  readonly maxLives = input<number | null>(null);

  /** Re-read the inventory, offered inside the stale notice. */
  readonly refresh = output<void>();

  private readonly i18n = inject(I18nPort);

  /**
   * When Accounting last answered, in the user's language (HU-16 CA3): the stale notice tells how
   * old the data is in words, not as the raw ISO instant the backend sends.
   */
  protected readonly lastReadAt = computed(() => {
    const raw = this.view().retrievedAt;
    const at = raw ? new Date(raw) : null;
    if (!at || Number.isNaN(at.getTime())) return raw ?? '';
    return new Intl.DateTimeFormat(this.i18n.locale(), {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(at);
  });
}
