import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericBadge } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  inventoryStatusLabel,
  isKnownInventoryStatus,
} from '../../data-access/inventory/inventory.models';
import type { InventoryItemView } from '../../data-access/inventory/inventory.models';

const STATUS_TONE = {
  AVAILABLE: 'primary',
  EQUIPPED: 'success',
  RESERVED: 'gold',
  CONSUMED: 'neutral',
} as const;

/**
 * One inventory item (T-40.3). Purely presentational and read-only: it renders an
 * item and injects no data-access, per the Container/Presentational split of `AGENTS.md`.
 */
@Component({
  selector: 'app-inventory-item-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GenericBadge, TPipe],
  template: `
    <div class="head">
      <h3 class="name title-font">{{ item().itemName }}</h3>
      <generic-badge [tone]="tone()" appearance="outline" size="sm">
        {{ statusLabel() }}
      </generic-badge>
    </div>

    <p class="effect">{{ item().itemEffect }}</p>

    <dl class="meta">
      <div class="meta-row">
        <dt class="ui-font">{{ 'inventoryRm.state' | t }}</dt>
        <dd class="ui-font">{{ statusLabel() }}</dd>
      </div>
      <div class="meta-row">
        <dt class="ui-font">{{ 'inventoryRm.type' | t }}</dt>
        <dd class="ui-font">{{ item().itemType }}</dd>
      </div>
      <div class="meta-row">
        <dt class="ui-font">{{ 'inventoryRm.appliesTo' | t }}</dt>
        <dd class="ui-font">{{ item().applicableChallengeScope }}</dd>
      </div>
      <div class="meta-row">
        <dt class="ui-font">{{ 'inventoryRm.uses' | t }}</dt>
        <dd class="ui-font tabular">{{ item().remainingUses }} / {{ item().maxCharges }}</dd>
      </div>
    </dl>
  `,
  styleUrl: './inventory-item-card.component.css',
})
export class InventoryItemCardComponent {
  readonly item = input.required<InventoryItemView>();

  private readonly i18n = inject(I18nPort);

  protected readonly statusLabel = computed(() => {
    this.i18n.lang();
    const status = this.item().status;
    const label = inventoryStatusLabel(status);
    return isKnownInventoryStatus(status) ? this.i18n.t(label) : label;
  });

  /** Unknown statuses fall back to `neutral` instead of guessing a colour. */
  protected readonly tone = computed(() => {
    const status = this.item().status;
    return isKnownInventoryStatus(status) ? STATUS_TONE[status] : 'neutral';
  });
}
