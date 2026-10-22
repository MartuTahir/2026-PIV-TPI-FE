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
  styles: `
    :host {
      display: block;
      padding: var(--space-4);
      border: 2px solid var(--border-subtle);
      border-radius: var(--radius-control);
      background: var(--bg-surface-alt);
    }
    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
    }
    .name {
      font-size: 0.75rem;
      line-height: 1.6;
    }
    .effect {
      margin-top: var(--space-2);
      font-size: 0.875rem;
      opacity: 0.85;
    }
    .meta {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-1) var(--space-4);
      margin: var(--space-3) 0 0;
    }
    .meta-row {
      display: flex;
      align-items: baseline;
      gap: calc(var(--space-1) * 1.5);
    }
    dt {
      font-size: 0.625rem;
      opacity: 0.6;
    }
    dd {
      margin: 0;
      font-size: 0.75rem;
    }
  `,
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
