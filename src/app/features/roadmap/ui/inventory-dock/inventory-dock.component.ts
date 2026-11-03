import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericBadge, GenericButton } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  ITEM_SCOPE_SECTIONS,
  type AccountingItem,
  type ItemScopeSection,
} from '../../../accounting/data-access/accounting.models';
import { AccountingItemSlotComponent } from '../../../accounting/ui/accounting-item-slot/accounting-item-slot.component';
import type { InventoryView } from '../../data-access/inventory/inventory.models';
import { LivesComponent } from '../lives/lives.component';

/** An item of the team with the units of it that are picked. */
export interface ChosenStack {
  readonly stack: AccountingItem;
  readonly count: number;
}

/** The items of the team that apply to one kind of challenge, and how many units that makes. */
export interface TeamGroup {
  readonly section: ItemScopeSection;
  readonly entries: readonly ChosenStack[];
  readonly units: number;
}

/**
 * The team of the student: their lives, the items they have picked and the single button that
 * equips them. It uses the tokens of the app as they are, so it follows the theme and the
 * appearance (light, dark, sober, arcade) like the rest of the screen.
 * Purely presentational: the HUD owns the selection and decides when the button is allowed.
 */
@Component({
  selector: 'app-inventory-dock',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AccountingItemSlotComponent, GenericBadge, GenericButton, LivesComponent, TPipe],
  templateUrl: './inventory-dock.component.html',
  styleUrl: './inventory-dock.component.css',
})
export class InventoryDockComponent {
  readonly view = input.required<InventoryView>();

  /** Maximum lives of the course; `null` while unknown. */
  readonly maxLives = input<number | null>(null);

  /** Titles of the challenges holding a reserved life, when the page could name them. */
  readonly reservedIn = input<readonly string[]>([]);

  /** Every item of the team, whatever its kind of challenge, with its picked units. */
  readonly chosen = input.required<readonly ChosenStack[]>();

  /** Units of the backpack picked, as the button counts them: the limit of nine applies to these. */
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

  /**
   * The team told apart by the kind of challenge each item is for, with the same names and
   * colours the backpack of Accounting gives them. A kind with nothing picked is not listed.
   */
  protected readonly groups = computed<TeamGroup[]>(() =>
    ITEM_SCOPE_SECTIONS.map(section => {
      const entries = this.chosen().filter(entry => entry.stack.scope === section.scope);
      return { section, entries, units: entries.reduce((sum, entry) => sum + entry.count, 0) };
    }).filter(group => group.entries.length > 0),
  );

  /** Every unit listed in the team, including equipped ones the backpack cannot list. */
  protected readonly teamUnits = computed(() =>
    this.chosen().reduce((sum, entry) => sum + entry.count, 0),
  );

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
