import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericBadge, GenericButton, type ArcadeTone } from '@2026-p4-fe/ui';

import {
  EQUIP_BLOCKER_LABEL,
  equipBlocker,
  inventoryStatusLabel,
  isKnownInventoryStatus,
} from '../../data-access/inventory/inventory.models';
import type { InventoryItemView } from '../../data-access/inventory/inventory.models';

const STATUS_TONE: Record<string, ArcadeTone> = {
  EQUIPPED: 'green',
  AVAILABLE: 'cyan',
  CONSUMED: 'neutral',
};

/**
 * One inventory item (T-35.4). Purely presentational: it takes an item plus the
 * free-lives count and reports the intent upwards, with no data-access injection,
 * per the Container/Presentational split of `AGENTS.md`.
 */
@Component({
  selector: 'app-inventory-item-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GenericBadge, GenericButton],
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

    <div class="actions">
      @if (equipped()) {
        <generic-button
          variant="ghost"
          size="sm"
          [disabled]="busy()"
          (click)="unequip.emit(item().itemInstanceId)"
        >
          {{ busy() ? 'quitando…' : 'desequipar' }}
        </generic-button>
      } @else {
        <generic-button
          variant="cyan"
          size="sm"
          [disabled]="!canEquip() || busy()"
          (click)="equip.emit(item().itemInstanceId)"
        >
          {{ busy() ? 'equipando…' : 'equipar' }}
        </generic-button>
      }
      @if (blockerLabel(); as why) {
        <span class="why ui-font">{{ why }}</span>
      }
    </div>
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
    .actions {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin-top: 0.875rem;
    }
    .why {
      font-size: 0.625rem;
      opacity: 0.7;
    }
  `,
})
export class InventoryItemCardComponent {
  readonly item = input.required<InventoryItemView>();
  /** Free lives of the inventory; an item needs one to be equipped. */
  readonly freeLives = input.required<number>();
  /** Instance currently in flight, so its own button can show a pending label. */
  readonly busy = input(false);

  readonly equip = output<string>();
  readonly unequip = output<string>();

  protected readonly equipped = computed(() => this.item().status === 'EQUIPPED');

  private readonly blocker = computed(() => equipBlocker(this.item(), this.freeLives()));

  protected readonly canEquip = computed(() => this.blocker() === null);

  /** null when the item can be equipped, otherwise why the button is disabled. */
  protected readonly blockerLabel = computed(() => {
    const reason = this.blocker();
    return reason ? EQUIP_BLOCKER_LABEL[reason] : null;
  });

  protected readonly statusLabel = computed(() => inventoryStatusLabel(this.item().status));

  /** Unknown statuses fall back to `neutral` instead of guessing a colour. */
  protected readonly tone = computed<ArcadeTone>(() => {
    const status = this.item().status;
    return isKnownInventoryStatus(status) ? STATUS_TONE[status] : 'neutral';
  });
}
