import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { CdkDrag, CdkDragDrop, CdkDropList, CdkDropListGroup } from '@angular/cdk/drag-drop';

import {
  GenericBadge,
  GenericButton,
  GenericDropdown,
  GenericEmptyState,
  GenericFilterChips,
  GenericIcon,
  GenericItemIcon,
  GenericItemSlot,
  GenericPagination,
  GenericSearchField,
  GenericSectionCard,
  GenericSwitch,
} from '@2026-p4-fe/ui';
import type { GenericFilterChipOption, GenericMenuItem, ItemSlotState } from '@2026-p4-fe/ui';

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
import {
  FILTER_KINDS,
  INVENTORY_SORTS,
  NO_INVENTORY_FILTERS,
  UNFILTERED_SCOPES,
  countFreeBy,
  filterInventory,
  hasInventoryFilters,
  kindOf,
  sortInventory,
} from '../../data-access/inventory-filters';
import type { InventoryFilters, InventorySort } from '../../data-access/inventory-filters';
import { AccountingBackpackComponent } from '../accounting-backpack/accounting-backpack.component';
import { AccountingItemSlotComponent } from '../accounting-item-slot/accounting-item-slot.component';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { MascotComponent } from '../../../../core/ui/mascot/mascot.component';
import type { MascotMood } from '../../../../core/ui/mascot/mascot.component';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { ACCOUNTING_HELP_TOPICS } from '../../help-topics';
import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';

/** Available items shown at once; the pager below the list shows the rest. */
export const POOL_PAGE_SIZE = 20;

/** The page size is fixed, so the pager offers no size select. */
const NO_PAGE_SIZE_CHOICES: number[] = [];

/** Types with a text of what they do, for items Accounting sends without a description. */
const DESCRIBED_KINDS: readonly string[] = ['SHIELD', 'LIFE', 'BOOST_XP', 'BOOST_COINS'];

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
 * three slots each, one unit of an item per slot; general items fit in any row. In the middle,
 * every available item in one list, narrowed by name, scope, type and room in the backpack, in
 * the order the student picks and paged below. On the right, a card with the picked item and its
 * "Equipar" or "Quitar" action; a free slot pressed while an item is picked also receives it.
 * Items also move by dragging them between the list and the slots. Every change is the whole
 * selection the page sends to Accounting.
 */
@Component({
  selector: 'app-economy-inventory',
  imports: [
    AnnouncePaginationDirective,
    TPipe,
    CdkDrag,
    CdkDropList,
    CdkDropListGroup,
    GenericBadge,
    GenericButton,
    GenericDropdown,
    GenericEmptyState,
    GenericFilterChips,
    GenericIcon,
    GenericItemIcon,
    GenericItemSlot,
    GenericPagination,
    GenericSearchField,
    GenericSectionCard,
    GenericSwitch,
    AccountingBackpackComponent,
    AccountingItemSlotComponent,
    HelpHintComponent,
    MascotComponent,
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

  /** What the student narrowed the available items to; cleared on another course. */
  protected readonly filters = linkedSignal<string, InventoryFilters>({
    source: this.courseId,
    computation: () => NO_INVENTORY_FILTERS,
  });
  protected readonly sort = signal<InventorySort>('name');

  /** Page asked for; the first one again whenever the course, the filters or the order change. */
  private readonly requestedPage = linkedSignal({
    source: () => [this.courseId(), this.filters(), this.sort()] as const,
    computation: () => 0,
  });

  /** List of available items, focused after a page change so the reader starts on it. */
  private readonly results = viewChild<ElementRef<HTMLElement>>('results');

  protected readonly pageSize = POOL_PAGE_SIZE;
  protected readonly noPageSizeChoices = NO_PAGE_SIZE_CHOICES;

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

  /** Items with units outside the backpack, the ones the list can show. */
  private readonly available = computed(() =>
    [...this.stock().values()].filter(entry => entry.free.length > 0),
  );

  /** Available items left by the filters, in the order the student picked. */
  protected readonly shown = computed(() => {
    const layout = this.layout();
    const fits = (scope: ItemScope): boolean => firstFreeSlot(layout, scope) !== null;
    return sortInventory(filterInventory(this.available(), this.filters(), fits), this.sort());
  });

  /** The page shown: the one asked for, pulled back when the list shrinks below it. */
  protected readonly page = computed(() => {
    const lastPage = Math.max(0, Math.ceil(this.shown().length / POOL_PAGE_SIZE) - 1);
    return Math.min(this.requestedPage(), lastPage);
  });

  protected readonly pageEntries = computed(() => {
    const start = this.page() * POOL_PAGE_SIZE;
    return this.shown().slice(start, start + POOL_PAGE_SIZE);
  });

  protected readonly hasFilters = computed(() => hasInventoryFilters(this.filters()));

  /** One chip per filtered scope with its free units; an empty scope can only be turned off. */
  protected readonly scopeOptions = computed((): GenericFilterChipOption[] => {
    this.i18n.lang();
    const counts = countFreeBy(this.available(), item => item.scope);
    const picked = this.filters().scopes;
    const offered = this.sections().filter(section => !UNFILTERED_SCOPES.includes(section.scope));
    return offered.map(section => {
      const count = counts.get(section.scope) ?? 0;
      return {
        value: section.scope,
        label: this.i18n.t(section.labelKey),
        count,
        disabled: count === 0 && !picked.includes(section.scope),
      };
    });
  });

  /** One chip per filtered type the student has, plus the picked ones, with their free units. */
  protected readonly kindOptions = computed((): GenericFilterChipOption[] => {
    this.i18n.lang();
    const counts = countFreeBy(this.available(), kindOf);
    const picked = this.filters().kinds;
    return FILTER_KINDS.filter(kind => counts.has(kind) || picked.includes(kind)).map(kind => ({
      value: kind,
      label: this.i18n.t(`accounting.inventory.kinds.${kind}`),
      count: counts.get(kind) ?? 0,
    }));
  });

  protected readonly sortOptions = computed((): GenericMenuItem[] => {
    this.i18n.lang();
    return INVENTORY_SORTS.map(id => ({
      id,
      label: this.i18n.t(`accounting.inventory.filters.sort.${id}`),
    }));
  });

  /** The trigger names the order in use, so the menu needs no label above it. */
  protected readonly sortTrigger = computed(() => {
    this.i18n.lang();
    return this.i18n.t('accounting.inventory.filters.sortTrigger', {
      sort: this.i18n.t(`accounting.inventory.filters.sort.${this.sort()}`),
    });
  });

  protected readonly resultsLabel = computed(() => {
    this.i18n.lang();
    return this.i18n.t('accounting.inventory.filters.results', {
      count: this.shown().length,
      total: this.available().length,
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

  /** The mascot over the suitcase is startled by a failed save and happy with a picked item. */
  protected readonly mascotMood = computed((): MascotMood => {
    if (this.saveError()) return 'oops';
    return this.selected() ? 'happy' : 'idle';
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

  protected dropOnPool(event: CdkDragDrop<unknown, unknown, DragData>): void {
    const data = event.item.data;
    if (data.from === 'slot') this.remove(data.instanceId);
  }

  protected setFilters(change: Partial<InventoryFilters>): void {
    this.filters.update(filters => ({ ...filters, ...change }));
  }

  protected clearFilters(): void {
    this.filters.set(NO_INVENTORY_FILTERS);
  }

  protected setSort(id: string): void {
    const sort = INVENTORY_SORTS.find(known => known === id);
    if (sort) this.sort.set(sort);
  }

  /** Another page: the list takes the focus, so a keyboard or screen reader starts on it. */
  protected changePage(page: number): void {
    this.requestedPage.set(page);
    this.results()?.nativeElement.focus();
  }

  /** Uses left of a multi-use item, e.g. 3 of 3; `null` for an item used once. */
  protected usesOf(item: AccountingItem): { left: number; max: number } | null {
    return (item.maxCharges ?? 1) > 1 && item.remainingUses !== undefined
      ? { left: item.remainingUses, max: item.maxCharges ?? 1 }
      : null;
  }

  /** What the item does: its own text, else the one of its type; `null` when there is none. */
  protected descriptionOf(item: AccountingItem): string | null {
    if (item.description) return item.description;
    this.i18n.lang();
    const kind = kindOf(item);
    return DESCRIBED_KINDS.includes(kind)
      ? this.i18n.t(`accounting.inventory.kindDescriptions.${kind}`)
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
