import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
} from '@angular/core';
import { CdkDrag, CdkDragDrop, CdkDropList, CdkDropListGroup } from '@angular/cdk/drag-drop';

import {
  GenericBadge,
  GenericButton,
  GenericIcon,
  GenericItemIcon,
  GenericItemSlot,
  GenericSearchField,
} from '@2026-p4-fe/ui';
import type { ItemSlotState } from '@2026-p4-fe/ui';

import { filterByName } from '../../data-access/accounting-stock';
import { ITEM_SCOPE_SECTIONS } from '../../data-access/accounting.models';
import type {
  AccountingItem,
  CourseAccounting,
  ItemScope,
  ItemScopeSection,
} from '../../data-access/accounting.models';
import { loadRowPreferences, saveRowPreferences } from '../../data-access/bag-row-preferences';
import {
  BAG_ROWS,
  SLOTS_PER_ROW,
  buildLayout,
  canEquipIn,
  firstFreeSlot,
  isEquippable,
  layoutPreferences,
  layoutSelection,
  placeUnit,
  removeUnit,
  slotOf,
  unitIds,
} from '../../data-access/equip-layout';
import type { BagLayout, BagRow, BagSlot } from '../../data-access/equip-layout';
import { AccountingBackpackComponent } from '../accounting-backpack/accounting-backpack.component';
import { AccountingItemSlotComponent } from '../accounting-item-slot/accounting-item-slot.component';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { ACCOUNTING_HELP_TOPICS } from '../../help-topics';

/** Items shown at once in each group of available items; the arrows page the rest. */
export const POOL_PAGE_SIZE = 10;

/** One item of the stock: its units and how many of them are not in the backpack. */
interface StockEntry {
  item: AccountingItem;
  units: string[];
  free: string[];
}

/** What the student is dragging: a free unit of the stock or the unit of a slot. */
type DragData =
  | { from: 'pool'; itemId: string; scope: ItemScope }
  | { from: 'slot'; instanceId: string; scope: ItemScope };

/** What the student picked to read about it and equip or remove it. */
type Picked = { from: 'pool'; itemId: string } | { from: 'slot'; instanceId: string };

/**
 * Inventory screen of one course. On the left, the backpack: a row per kind of challenge with
 * three slots each, one unit of an item per slot; general items fit in any row. On the right,
 * the picked item with its "Equipar" or "Quitar" action, and the available items by scope, each
 * group with its own search and pages. Items move by dragging them between the stock and the
 * slots, by picking one and pressing a free slot, or with the action of the picked item. Every
 * change is the whole selection the page sends to Accounting.
 */
@Component({
  selector: 'app-economy-inventory',
  imports: [
    TPipe,
    CdkDrag,
    CdkDropList,
    CdkDropListGroup,
    GenericBadge,
    GenericButton,
    GenericIcon,
    GenericItemIcon,
    GenericItemSlot,
    GenericSearchField,
    AccountingBackpackComponent,
    AccountingItemSlotComponent,
    HelpHintComponent,
  ],
  templateUrl: './economy-inventory.component.html',
  styleUrl: './economy-inventory.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EconomyInventoryComponent {
  readonly course = input.required<CourseAccounting>();
  /** True while the page is saving the last selection. */
  readonly saving = input(false);
  /** Key of the message about the last save, when it did not go through. */
  readonly saveError = input<string | null>(null);

  /** Emitted with every instance that must stay EQUIPPED after a change of the backpack. */
  readonly selectionChange = output<string[]>();

  /** Definition of the item statuses, in the help button beside the title. */
  protected readonly help = ACCOUNTING_HELP_TOPICS;

  private readonly i18n = inject(I18nPort);

  /** A computed so the resets below only follow the id, not every refresh of the course. */
  private readonly courseId = computed(() => this.course().courseId);

  /** Row the student put each unit in, kept by this browser for the course. */
  private readonly preferences = linkedSignal(() => loadRowPreferences(this.courseId()));

  /** The backpack: what Accounting reports as EQUIPPED, changed by the student until it saves. */
  protected readonly layout = linkedSignal<readonly AccountingItem[], BagLayout>({
    source: () => this.course().equippedItems,
    computation: equipped => buildLayout(equipped, untracked(this.preferences)),
  });

  /** What the student picked; it resets when the student moves to another course. */
  protected readonly picked = linkedSignal<string, Picked | null>({
    source: this.courseId,
    computation: () => null,
  });

  /** Scope of the item being dragged, so the slots can say whether it fits. */
  protected readonly dragging = signal<ItemScope | null>(null);

  /** Search text and page of each group of available items. */
  protected readonly queries = signal<Partial<Record<ItemScope, string>>>({});
  protected readonly pages = linkedSignal<string, Partial<Record<ItemScope, number>>>({
    source: this.courseId,
    computation: () => ({}),
  });

  protected readonly backpackLabel = computed(() => {
    this.i18n.lang();
    return this.i18n.t('accounting.inventory.backpackOf', { course: this.course().courseName });
  });

  /** Every item the student can move, by id: the available and the equipped units together. */
  private readonly stock = computed(() => {
    const placed = new Set(layoutSelection(this.layout()));
    const { unlockedItems, equippedItems } = this.course();
    const entries = new Map<string, StockEntry>();
    for (const item of [...unlockedItems, ...equippedItems]) {
      const entry = entries.get(item.id);
      const units = unitIds(item);
      if (entry) {
        entry.units.push(...units);
      } else {
        entries.set(item.id, { item, units: [...units], free: [] });
      }
    }
    for (const entry of entries.values()) {
      entry.free = entry.units.filter(id => !placed.has(id));
    }
    return entries;
  });

  /** Item of each unit, to draw the slots. */
  private readonly unitItems = computed(() => {
    const byUnit = new Map<string, AccountingItem>();
    for (const entry of this.stock().values()) {
      for (const id of entry.units) byUnit.set(id, entry.item);
    }
    return byUnit;
  });

  protected readonly placedCount = computed(() => layoutSelection(this.layout()).length);
  protected readonly capacity = BAG_ROWS.length * SLOTS_PER_ROW;

  protected readonly equippedLabel = computed(() => {
    this.i18n.lang();
    return this.i18n.t('accounting.inventory.slotsUsed', {
      count: this.placedCount(),
      total: this.capacity,
    });
  });

  /** Rows of the backpack with the item of each slot. */
  protected readonly rows = computed(() => {
    const layout = this.layout();
    const items = this.unitItems();
    return BAG_ROWS.map(row => ({
      row,
      section: this.sectionOfScope(row),
      filled: layout[row].some(id => id !== null),
      cells: layout[row].map(id => ({
        id,
        item: id === null ? null : (items.get(id) ?? null),
      })),
    }));
  });

  /** Every scope with a group; the unknown one only when some item has it. */
  protected readonly sections = computed(() =>
    ITEM_SCOPE_SECTIONS.filter(
      section =>
        section.scope !== 'OTHER' ||
        [...this.stock().values()].some(entry => entry.item.scope === 'OTHER'),
    ),
  );

  /** Free units by scope, narrowed by the search of each group, and the page shown. */
  protected readonly groups = computed(() => {
    const queries = this.queries();
    const pages = this.pages();
    const entries = [...this.stock().values()].filter(entry => entry.free.length > 0);
    return this.sections().map(section => {
      const ofScope = entries.filter(entry => entry.item.scope === section.scope);
      const names = new Set(
        filterByName(
          ofScope.map(entry => entry.item),
          queries[section.scope] ?? '',
        ).map(item => item.id),
      );
      const matches = ofScope.filter(entry => names.has(entry.item.id));
      const pageCount = Math.max(Math.ceil(matches.length / POOL_PAGE_SIZE), 1);
      const page = Math.min(pages[section.scope] ?? 0, pageCount - 1);
      return {
        section,
        units: ofScope.reduce((total, entry) => total + entry.free.length, 0),
        query: queries[section.scope] ?? '',
        page,
        pageCount,
        entries: matches.slice(page * POOL_PAGE_SIZE, (page + 1) * POOL_PAGE_SIZE),
      };
    });
  });

  /** The picked item with what can be done with it, while it is still there. */
  protected readonly selected = computed(() => {
    const picked = this.picked();
    if (!picked) return null;
    if (picked.from === 'slot') {
      const item = this.unitItems().get(picked.instanceId);
      return item && slotOf(this.layout(), picked.instanceId)
        ? { item, from: 'slot' as const, free: 0, slot: null }
        : null;
    }
    const entry = this.stock().get(picked.itemId);
    if (!entry || entry.free.length === 0) return null;
    return {
      item: entry.item,
      from: 'pool' as const,
      free: entry.free.length,
      slot: firstFreeSlot(this.layout(), entry.item.scope),
    };
  });

  /** Scope of the item that would go into a slot now: the dragged one or the picked one. */
  private readonly incoming = computed<ItemScope | null>(() => {
    const dragging = this.dragging();
    if (dragging) return dragging;
    const selected = this.selected();
    return selected?.from === 'pool' ? selected.item.scope : null;
  });

  /** Whether the item being moved fits a slot, so the slot lights up or dims. */
  protected slotState(row: BagRow): ItemSlotState {
    const scope = this.incoming();
    if (!scope) return 'empty';
    return canEquipIn(scope, row) ? 'ready' : 'off';
  }

  protected isPicked(target: Picked): boolean {
    const picked = this.picked();
    if (picked?.from === 'pool' && target.from === 'pool') return picked.itemId === target.itemId;
    if (picked?.from === 'slot' && target.from === 'slot') {
      return picked.instanceId === target.instanceId;
    }
    return false;
  }

  protected pickFromPool(item: AccountingItem): void {
    this.picked.set(
      this.isPicked({ from: 'pool', itemId: item.id }) ? null : { from: 'pool', itemId: item.id },
    );
  }

  protected pickFromSlot(instanceId: string): void {
    this.picked.set(
      this.isPicked({ from: 'slot', instanceId }) ? null : { from: 'slot', instanceId },
    );
  }

  /** "Equipar": one free unit of the picked item goes to the first free slot it fits. */
  protected equipPicked(): void {
    const selected = this.selected();
    if (selected?.from !== 'pool' || !selected.slot) return;
    this.equipInto(selected.item.id, selected.slot);
  }

  /** A free slot pressed while an item of the stock is picked receives one unit of it. */
  protected placePicked(row: BagRow, index: number): void {
    const picked = this.picked();
    if (picked?.from === 'pool') this.equipInto(picked.itemId, { row, index });
  }

  /** "Quitar" of the picked unit. */
  protected removePicked(): void {
    const picked = this.picked();
    if (picked?.from === 'slot') this.remove(picked.instanceId);
  }

  /** "Quitar": the unit leaves its slot and goes back to the stock. */
  protected remove(instanceId: string): void {
    if (!slotOf(this.layout(), instanceId)) return;
    if (this.isPicked({ from: 'slot', instanceId })) this.picked.set(null);
    this.commit(removeUnit(this.layout(), instanceId));
  }

  protected dragStarted(scope: ItemScope): void {
    this.dragging.set(scope);
  }

  protected dragEnded(): void {
    this.dragging.set(null);
  }

  /** Only free slots of a row the dragged item fits take it. */
  protected readonly canEnterSlot = (
    drag: CdkDrag<DragData>,
    drop: CdkDropList<BagSlot>,
  ): boolean => {
    const { row, index } = drop.data;
    const current = this.layout()[row][index];
    const data = drag.data;
    return (
      canEquipIn(data.scope, row) &&
      (current === null || (data.from === 'slot' && current === data.instanceId))
    );
  };

  /** The stock only takes units that come from a slot. */
  protected readonly canEnterPool = (drag: CdkDrag<DragData>): boolean => drag.data.from === 'slot';

  protected dropOnSlot(event: CdkDragDrop<BagSlot, unknown, DragData>): void {
    const data = event.item.data;
    const slot = event.container.data;
    if (data.from === 'pool') {
      this.equipInto(data.itemId, slot);
      return;
    }
    const next = placeUnit(this.layout(), data.instanceId, data.scope, slot);
    if (next) this.commit(next);
  }

  protected dropOnPool(event: CdkDragDrop<ItemScope, unknown, DragData>): void {
    const data = event.item.data;
    if (data.from === 'slot') this.remove(data.instanceId);
  }

  protected search(scope: ItemScope, query: string): void {
    this.queries.update(queries => ({ ...queries, [scope]: query }));
    this.pages.update(pages => ({ ...pages, [scope]: 0 }));
  }

  protected turnPage(scope: ItemScope, page: number): void {
    this.pages.update(pages => ({ ...pages, [scope]: page }));
  }

  /** Uses left of a multi-use item, e.g. 3 of 3; `null` for an item used once. */
  protected usesOf(item: AccountingItem): { left: number; max: number } | null {
    return (item.maxCharges ?? 1) > 1 && item.remainingUses !== undefined
      ? { left: item.remainingUses, max: item.maxCharges ?? 1 }
      : null;
  }

  protected isEquippable(scope: ItemScope): boolean {
    return isEquippable(scope);
  }

  /** How the scope of an item is named; an unknown scope reads as the last, "other" one. */
  protected sectionOf(item: AccountingItem): ItemScopeSection {
    return this.sectionOfScope(item.scope);
  }

  protected slotLabel(row: BagRow, item: AccountingItem | null): string {
    this.i18n.lang();
    const scope = this.i18n.t(this.sectionOfScope(row).labelKey);
    return item
      ? this.i18n.t('accounting.inventory.slotWith', { item: item.name, scope })
      : this.i18n.t('accounting.inventory.emptySlot', { scope });
  }

  private sectionOfScope(scope: ItemScope): ItemScopeSection {
    return (
      ITEM_SCOPE_SECTIONS.find(section => section.scope === scope) ??
      ITEM_SCOPE_SECTIONS[ITEM_SCOPE_SECTIONS.length - 1]
    );
  }

  private equipInto(itemId: string, slot: BagSlot): void {
    const entry = this.stock().get(itemId);
    const unit = entry?.free[0];
    if (!entry || !unit) return;
    const next = placeUnit(this.layout(), unit, entry.item.scope, slot);
    if (!next) return;
    if (entry.free.length === 1 && this.isPicked({ from: 'pool', itemId })) {
      this.picked.set({ from: 'slot', instanceId: unit });
    }
    this.commit(next);
  }

  private commit(next: BagLayout): void {
    this.layout.set(next);
    const preferences = { ...this.preferences(), ...layoutPreferences(next) };
    this.preferences.set(preferences);
    saveRowPreferences(this.courseId(), preferences);
    this.selectionChange.emit(layoutSelection(next));
  }
}
