import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericBadge, GenericIcon } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { StatusFamily, statusView } from '../../../../core/ui/status/status-tone';
import {
  inventoryStatusLabel,
  isKnownInventoryStatus,
} from '../../data-access/inventory/inventory.models';
import type { InventoryItemView } from '../../data-access/inventory/inventory.models';

/** Each inventory status maps to a shared family (standards §12); the family picks the look. */
const STATUS_FAMILY = {
  AVAILABLE: 'done',
  EQUIPPED: 'running',
  RESERVED: 'attention',
  CONSUMED: 'idle',
} as const satisfies Record<string, StatusFamily>;

/**
 * One inventory item (T-40.3). Purely presentational and read-only: it renders an
 * item and injects no data-access, per the Container/Presentational split of `AGENTS.md`.
 */
@Component({
  selector: 'app-inventory-item-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GenericBadge, GenericIcon, TPipe],
  template: `
    <div class="head">
      <h3 class="name title-font">{{ item().itemName }}</h3>
      @let view = badge();
      <generic-badge [tone]="view.tone" [appearance]="view.appearance" size="sm">
        @if (view.icon; as icon) {
          <generic-icon [name]="icon" [size]="12" />
        }
        {{ statusLabel() }}
      </generic-badge>
    </div>

    <p class="effect">{{ effectLabel() }}</p>

    <dl class="meta">
      <div class="meta-row">
        <dt class="ui-font">{{ 'inventoryRm.state' | t }}</dt>
        <dd class="ui-font">{{ statusLabel() }}</dd>
      </div>
      <div class="meta-row">
        <dt class="ui-font">{{ 'inventoryRm.type' | t }}</dt>
        <dd class="ui-font">{{ typeLabel() }}</dd>
      </div>
      <div class="meta-row">
        <dt class="ui-font">{{ 'inventoryRm.appliesTo' | t }}</dt>
        <dd class="ui-font">{{ scopeLabel() }}</dd>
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

  protected readonly effectLabel = computed(() => this.codeLabel('effect', this.item().itemEffect));
  protected readonly typeLabel = computed(() => this.codeLabel('itemType', this.item().itemType));
  protected readonly scopeLabel = computed(() =>
    this.codeLabel('scope', this.item().applicableChallengeScope),
  );

  /** Tone, appearance and icon of the status badge. Unknown statuses are `idle` instead of guessing. */
  protected readonly badge = computed(() => {
    const status = this.item().status;
    return statusView(isKnownInventoryStatus(status) ? STATUS_FAMILY[status] : 'idle');
  });

  /** Accounting sends wire codes; a code without a dictionary entry is shown as it came. */
  private codeLabel(group: 'effect' | 'itemType' | 'scope', code: string): string {
    this.i18n.lang();
    if (!code) return '';
    const key = `inventoryRm.${group}.${code}`;
    return this.i18n.has(key) ? this.i18n.t(key) : code;
  }
}
