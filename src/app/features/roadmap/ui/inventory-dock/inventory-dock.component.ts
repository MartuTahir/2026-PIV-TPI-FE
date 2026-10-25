import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericButton } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import type { AccountingItem } from '../../../accounting/data-access/accounting.models';
import { AccountingItemSlotComponent } from '../../../accounting/ui/accounting-item-slot/accounting-item-slot.component';
import type { InventoryView } from '../../data-access/inventory/inventory.models';
import { LivesComponent } from '../lives/lives.component';

/** An item of the team with the units of it that are picked. */
export interface ChosenStack {
  readonly stack: AccountingItem;
  readonly count: number;
}

/**
 * The team of the student: their lives, the items they have picked and the single button that
 * equips them. It sits on a dark scene (`rm-dark`) whatever the
 * theme is, as the other roadmap scenes do, so everything drawn on it keeps its contrast.
 * Purely presentational: the HUD owns the selection and decides when the button is allowed.
 */
@Component({
  selector: 'app-inventory-dock',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AccountingItemSlotComponent, GenericButton, LivesComponent, TPipe],
  host: { class: 'rm-dark', 'data-theme': 'dark' },
  templateUrl: './inventory-dock.component.html',
  styleUrl: './inventory-dock.component.css',
})
export class InventoryDockComponent {
  readonly view = input.required<InventoryView>();

  /** Maximum lives of the course; `null` while unknown. */
  readonly maxLives = input<number | null>(null);

  /** Items of the team that apply to the chosen type, with their picked units. */
  readonly chosen = input.required<readonly ChosenStack[]>();

  /** Picked units that do not apply to the chosen type: they stay equipped and are not listed. */
  readonly others = input(0);

  /** Units picked for the chosen type, as the button counts them. */
  readonly total = input.required<number>();

  /** True when no other unit fits in the backpack. */
  readonly full = input(false);

  /** True while the data may be out of date: nothing can be equipped then. */
  readonly locked = input(false);

  /** True when the selection is not what is equipped now. */
  readonly dirty = input(false);

  /** True while the selection is being saved. */
  readonly saving = input(false);

  /** The student pressed an item of the team to take a unit out. */
  readonly dropped = output<AccountingItem>();

  /** The student pressed the equip button. */
  readonly equip = output<void>();

  private readonly i18n = inject(I18nPort);

  protected readonly canEquip = computed(() => this.dirty() && !this.saving() && !this.locked());

  protected readonly equipLabel = computed(() => {
    this.i18n.lang();
    if (this.saving()) return this.i18n.t('inventoryRm.dock.saving');
    return this.total() > 0
      ? this.i18n.t('inventoryRm.dock.equip', { count: this.total() })
      : this.i18n.t('inventoryRm.dock.saveTeam');
  });

  protected pressEquip(): void {
    if (this.canEquip()) this.equip.emit();
  }
}
