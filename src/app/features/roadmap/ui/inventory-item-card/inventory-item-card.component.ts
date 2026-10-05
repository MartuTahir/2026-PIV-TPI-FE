import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericBadge, type ArcadeTone } from '@2026-p4-fe/ui';

import {
  inventoryStatusLabel,
  isKnownInventoryStatus,
} from '../../data-access/inventory/inventory.models';
import type { InventoryItemView } from '../../data-access/inventory/inventory.models';

const STATUS_TONE: Record<string, ArcadeTone> = {
  AVAILABLE: 'cyan',
  EQUIPPED: 'green',
  RESERVED: 'gold',
  CONSUMED: 'neutral',
};

/**
 * One inventory item (T-40.3). Purely presentational and read-only: it renders an
 * item and injects no data-access, per the Container/Presentational split of `AGENTS.md`.
 */
@Component({
  selector: 'app-inventory-item-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GenericBadge],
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
        <dt class="ui-font">Estado</dt>
        <dd class="ui-font">{{ statusLabel() }}</dd>
      </div>
      <div class="meta-row">
        <dt class="ui-font">Tipo</dt>
        <dd class="ui-font">{{ item().itemType }}</dd>
      </div>
      <div class="meta-row">
        <dt class="ui-font">Aplica a</dt>
        <dd class="ui-font">{{ item().applicableChallengeScope }}</dd>
      </div>
      <div class="meta-row">
        <dt class="ui-font">Usos</dt>
        <dd class="ui-font tabular">{{ item().remainingUses }} / {{ item().maxCharges }}</dd>
      </div>
    </dl>
  `,
  styles: `
    :host {
      display: block;
      padding: 1rem;
      border: 2px solid var(--border-subtle);
      border-radius: 0.5rem;
      background: var(--bg-surface-alt);
    }
    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
    }
    .name {
      font-size: 0.75rem;
      line-height: 1.6;
    }
    .effect {
      margin-top: 0.5rem;
      font-size: 0.875rem;
      opacity: 0.85;
    }
    .meta {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem 1rem;
      margin: 0.75rem 0 0;
    }
    .meta-row {
      display: flex;
      align-items: baseline;
      gap: 0.375rem;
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

  protected readonly statusLabel = computed(() => inventoryStatusLabel(this.item().status));

  /** Unknown statuses fall back to `neutral` instead of guessing a colour. */
  protected readonly tone = computed<ArcadeTone>(() => {
    const status = this.item().status;
    return isKnownInventoryStatus(status) ? STATUS_TONE[status] : 'neutral';
  });
}
