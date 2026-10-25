import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  afterRenderEffect,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
  viewChildren,
} from '@angular/core';
import { CdkDrag, CdkDragDrop, CdkDropList, CdkDropListGroup } from '@angular/cdk/drag-drop';
import { CdkConnectedOverlay } from '@angular/cdk/overlay';
import type {
  ConnectedOverlayPositionChange,
  ConnectedPosition,
  HorizontalConnectionPos,
} from '@angular/cdk/overlay';

import {
  GenericButton,
  GenericEmptyState,
  GenericIcon,
  GenericPagination,
  GenericSectionCard,
} from '@2026-p4-fe/ui';
import type { GenericRadioOption, ItemSlotState } from '@2026-p4-fe/ui';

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
  freeSlotFrom,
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
import { tileScope } from '../../data-access/item-art';
import { spareUnits } from '../../data-access/item-use';
import { AccountingItemSlotComponent } from '../accounting-item-slot/accounting-item-slot.component';
import { InventoryFiltersComponent } from '../inventory-filters/inventory-filters.component';
import type { FilterMenu } from '../inventory-filters/inventory-filters.component';
import { InventoryItemPopupComponent } from '../inventory-item-popup/inventory-item-popup.component';
import { InventorySuitcaseComponent } from '../inventory-suitcase/inventory-suitcase.component';
import type {
  SuitcaseDragData,
  SuitcaseRow,
} from '../inventory-suitcase/inventory-suitcase.component';
import type { StashMove } from '../item-viewer-3d/item-viewer-3d.component';
import type { ItemModelBuilder } from '../item-viewer-3d/item-viewer-3d.component';
import { buildBackpackModel } from '../accounting-backpack/backpack-model';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { HelpHintBesideTitleDirective } from '../../../../core/ui/help-hint/help-hint-beside-title.directive';
import type { MascotMood } from '../../../../core/ui/mascot/mascot.component';
import { ACCOUNTING_HELP_TOPICS } from '../../help-topics';
import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';
import { PickTileDirective } from './pick-tile.directive';

/**
 * Available items shown at once when the list cannot measure the room it has (a test, a phone with
 * the panels stacked); otherwise a page is as many tiles as fit the card. The pager shows the rest.
 */
export const POOL_PAGE_SIZE = 20;

/** Panels stacked one under the other: the list has no height of its own to fill. */
const STACKED_LAYOUT = '(width < 900px)';

/** Rows of tiles a page keeps at least, however short the card is. */
const MIN_POOL_ROWS = 2;

/** Height of a tile of the list when none is drawn to measure: the kit 52px tile, a quarter larger. */
const TILE_HEIGHT = 65;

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

/** What the student picked to read about it and equip or remove it. */
type Picked = { from: 'pool'; itemId: string } | { from: 'slot'; instanceId: string };

/**
 * Inventory screen of one course. On the left, the backpack: a row per kind of challenge with
 * three slots each, one unit of an item per slot; general items fit in any row. In the middle,
 * every available item in one list, narrowed by name, scope, type and room in the backpack, in
 * the order the student picks and paged below. Tapping an item opens a popup under its tile with
 * its "Equipar" or "Quitar" action; a free slot pressed while an item is picked also receives it.
 * A free slot pressed with nothing picked becomes the chosen slot: a double click on an available
 * item (or "Equipar") puts it there, and the next free slot of the row stays chosen for the next
 * one. Items also move by dragging them between the list and the slots. Every change is the whole
 * selection the page sends to Accounting.
 */
@Component({
  selector: 'app-economy-inventory',
  imports: [
    AnnouncePaginationDirective,
    TPipe,
    CdkConnectedOverlay,
    PickTileDirective,
    CdkDrag,
    CdkDropList,
    CdkDropListGroup,
    GenericButton,
    GenericEmptyState,
    GenericIcon,
    GenericPagination,
    GenericSectionCard,
    AccountingItemSlotComponent,
    InventoryFiltersComponent,
    InventoryItemPopupComponent,
    InventorySuitcaseComponent,
    HelpHintComponent,
    HelpHintBesideTitleDirective,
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
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  constructor() {
    afterNextRender(() => this.fitPageToList());
    // A picked item whose tile is not drawn (another page, also when a resized window changes the
    // page size) is let go: it would hide its popup and still go to the next free slot pressed.
    // Checked after rendering, once the tiles of the new page are there.
    afterRenderEffect(() => {
      if (this.picked() && !this.popupAnchor()) untracked(() => this.picked.set(null));
    });
  }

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

  /** Free slot the student chose to receive the next item; it resets on another course. */
  protected readonly target = linkedSignal<string, BagSlot | null>({
    source: this.courseId,
    computation: () => null,
  });

  /** Every tile drawn in the list, each marked with the item it picks. */
  private readonly poolTiles = viewChildren(PickTileDirective);

  /** The backpack, which draws the tiles of the slots. */
  private readonly suitcase = viewChild(InventorySuitcaseComponent);

  /** Each drawn tile by the item it picks; it follows the keys, so a reused tile is found again. */
  private readonly tileByKey = computed(() => {
    const tiles = [...this.poolTiles(), ...(this.suitcase()?.tiles() ?? [])];
    return new Map(tiles.map(tile => [tile.key(), tile.element] as const));
  });

  /**
   * Tile of the picked item drawn now; the popup hangs from it and focus returns to it. It follows
   * the unit into its slot when equipped, and it is gone when the tile leaves the page.
   */
  protected readonly popupAnchor = computed(() => {
    const picked = this.picked();
    if (!picked) return null;
    const key = picked.from === 'pool' ? `pool:${picked.itemId}` : `slot:${picked.instanceId}`;
    return this.tileByKey().get(key) ?? null;
  });

  /** Popup of the picked item, to move the focus into it. */
  private readonly popupPanel = viewChild(InventoryItemPopupComponent);

  /** Origin the closed popup keeps, since the overlay always needs one. */
  protected readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Under the tile, centred; near an edge it lines up with the tile instead, and with no room
   * below it opens above. The first one that fits wins. */
  protected readonly popupPositions: ConnectedPosition[] = (['bottom', 'top'] as const).flatMap(
    side =>
      (['center', 'start', 'end'] as const).map((x): ConnectedPosition => ({
        originX: x,
        originY: side,
        overlayX: x,
        overlayY: side === 'bottom' ? 'top' : 'bottom',
        offsetY: side === 'bottom' ? 12 : -12,
      })),
  );

  /** Where the popup opened, so its arrow points at the tile. */
  protected readonly popupPlacement = signal<{ above: boolean; align: HorizontalConnectionPos }>({
    above: false,
    align: 'center',
  });

  /** Last unit equipped or removed, by any means; the 3D backpack takes it in or gives it back. */
  protected readonly stashMove = signal<StashMove | null>(null);

  /** Why the last double click equipped nothing, read out until the next change. */
  protected readonly notice = signal<string | null>(null);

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

  /** Tiles per page: as many as fit the list, measured as it resizes. */
  protected readonly pageSize = signal(POOL_PAGE_SIZE);
  protected readonly noPageSizeChoices = NO_PAGE_SIZE_CHOICES;

  /**
   * The backpack of the course, kept while its look stays the same: every save refreshes the
   * course, and a new backpack would rebuild the 3D model and cut its animation short.
   */
  private readonly backpack = computed(() => this.course().backpack, {
    equal: (a, b) =>
      a.tone === b.tone &&
      a.emblemIcon === b.emblemIcon &&
      a.emblemText === b.emblemText &&
      a.modelUrl === b.modelUrl,
  });

  /** The backpack of the course in 3D, built in code: no backpack model file exists yet. */
  protected readonly backpackModel = computed((): ItemModelBuilder => {
    const backpack = this.backpack();
    return theme => buildBackpackModel(backpack, theme);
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
        // Each group knows only the purchase dates of its own units: keep them all, or the spare
        // rule reads the equipped units of an item that also has free ones as undated.
        if (item.instanceCreated) {
          entry.item = {
            ...entry.item,
            instanceCreated: { ...entry.item.instanceCreated, ...item.instanceCreated },
          };
        }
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
      perRow: SLOTS_PER_ROW,
    });
  });

  /** Units of the backpack no challenge would use, as it stands now: another of their effect goes first. */
  private readonly spare = computed(() => spareUnits(this.layout(), this.unitItems()));

  /** The picked unit of a slot is a spare, so its popup says why. */
  protected readonly pickedIsSpare = computed(() => {
    const picked = this.picked();
    return picked?.from === 'slot' && this.spare().has(picked.instanceId);
  });

  /** Rows of the backpack with what each slot holds and how it looks. */
  protected readonly suitcaseRows = computed((): SuitcaseRow[] => {
    const layout = this.layout();
    const items = this.unitItems();
    const spare = this.spare();
    return BAG_ROWS.map(row => ({
      row,
      section: this.sectionOfScope(row),
      filled: layout[row].some(id => id !== null),
      cells: layout[row].map((id, index) => {
        const item = id === null ? null : (items.get(id) ?? null);
        const isSpare = id !== null && spare.has(id);
        const label = this.slotLabel(row, item, index);
        return {
          id,
          item,
          label: isSpare ? this.i18n.t('accounting.inventory.spareSlot', { slot: label }) : label,
          state: this.slotState(row, index),
          chosen: this.isTarget(row, index),
          picked: id !== null && this.isPicked({ from: 'slot', instanceId: id }),
          spare: isSpare,
        };
      }),
    }));
  });

  /** What the suitcase says under its slots: why nothing was equipped, or the chosen slot. */
  protected readonly suitcaseStatus = computed(() => {
    const notice = this.notice();
    if (notice) return notice;
    const target = this.targetInfo();
    return target ? this.i18n.t('accounting.inventory.targetHint', { scope: target.scope }) : null;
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
    return sortInventory(
      filterInventory(this.available(), this.filters(), fits),
      this.sort(),
      this.i18n.locale(),
    );
  });

  /**
   * True when a slot is chosen and an item of `scope` cannot go in its row, so the list fades it
   * and the ones that can stand out.
   */
  protected isOffTarget(scope: ItemScope): boolean {
    const target = this.targetInfo();
    return target !== null && !canEquipIn(scope, target.row);
  }

  /** The popup shows while the picked item is still there and its tile is drawn. */
  protected readonly popupOpen = computed(
    () => this.popupAnchor() !== null && this.selected() !== null,
  );

  /** Closes the popup and lets go of the picked item. */
  protected closePopup(): void {
    this.picked.set(null);
  }

  /** Closed from inside the popup ("×" or Escape): focus goes back to the tile it hung from. */
  protected closePopupToTile(): void {
    const anchor = this.popupAnchor();
    this.closePopup();
    anchor?.querySelector<HTMLElement>('button, [tabindex]')?.focus();
  }

  /** Focus enters the popup when it opens, or when the button that had it was replaced. */
  protected focusPopup(): void {
    afterNextRender(() => this.popupPanel()?.focus(), { injector: this.injector });
  }

  /** A click elsewhere on the page closes it; clicks on this screen are tiles and slots, which
   * pick another item or take the picked one, so they handle the popup themselves. */
  protected closePopupOutside(event: MouseEvent): void {
    const target = event.target;
    if (target instanceof Node && this.host.nativeElement.contains(target)) return;
    this.closePopup();
  }

  protected onPopupPosition({ connectionPair }: ConnectedOverlayPositionChange): void {
    this.popupPlacement.set({
      above: connectionPair.overlayY === 'bottom',
      align: connectionPair.overlayX,
    });
  }

  protected onPopupKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') this.closePopupToTile();
  }

  /** True when an item of `scope` glows in its scope colour: always, unless the chosen slot rules it out. */
  protected glows(scope: ItemScope): boolean {
    return !this.isOffTarget(scope);
  }

  /** Kit scope of an item, which names the colour of its glow. */
  protected glowScope(scope: ItemScope): string {
    return tileScope(scope);
  }

  /** The page shown: the one asked for, pulled back when the list shrinks below it. */
  protected readonly page = computed(() => {
    const lastPage = Math.max(0, Math.ceil(this.shown().length / this.pageSize()) - 1);
    return Math.min(this.requestedPage(), lastPage);
  });

  protected readonly pageEntries = computed(() => {
    const size = this.pageSize();
    const start = this.page() * size;
    return this.shown().slice(start, start + size);
  });

  protected readonly hasFilters = computed(() => hasInventoryFilters(this.filters()));

  /**
   * The scope and type filters, each a group of checkboxes of the filters menu. Every option can be
   * checked along with the others, even one with no free units, so a picked scope never locks the
   * rest out.
   */
  protected readonly filterMenus = computed((): FilterMenu[] => {
    this.i18n.lang();
    const filters = this.filters();
    const scopeCounts = countFreeBy(this.available(), item => item.scope);
    const kindCounts = countFreeBy(this.available(), kindOf);
    const scopes = this.sections()
      .filter(section => !UNFILTERED_SCOPES.includes(section.scope))
      .map(section => ({
        value: section.scope,
        label: this.optionLabel(this.i18n.t(section.labelKey), scopeCounts.get(section.scope)),
      }));
    const kinds = FILTER_KINDS.filter(
      kind => kindCounts.has(kind) || filters.kinds.includes(kind),
    ).map(kind => ({
      value: kind,
      label: this.optionLabel(
        this.i18n.t(`accounting.inventory.kinds.${kind}`),
        kindCounts.get(kind),
      ),
    }));
    const menus: FilterMenu[] = [
      {
        id: 'scopes',
        label: this.i18n.t('accounting.inventory.filters.scopes'),
        anyLabel: this.i18n.t('accounting.inventory.filters.anyScope'),
        options: scopes,
      },
    ];
    if (kinds.length > 0) {
      menus.push({
        id: 'kinds',
        label: this.i18n.t('accounting.inventory.filters.kinds'),
        anyLabel: this.i18n.t('accounting.inventory.filters.anyKind'),
        options: kinds,
      });
    }
    return menus;
  });

  /** One order at a time, so the menu lists them as radios. */
  protected readonly sortOptions = computed((): GenericRadioOption[] => {
    this.i18n.lang();
    return INVENTORY_SORTS.map(id => ({
      value: id,
      label: this.i18n.t(`accounting.inventory.filters.sort.${id}`),
    }));
  });

  /** Filters of the menu in use: each checked scope or type and "only what fits now". The search
   * is beside the menu, so it is not counted. */
  protected readonly activeFilters = computed(() => {
    const { scopes, kinds, fitsNow } = this.filters();
    return scopes.length + kinds.length + (fitsNow ? 1 : 0);
  });

  /** What the trigger of the menu says: how many filters are on and the order in use. */
  protected readonly filtersSummary = computed(() => {
    this.i18n.lang();
    const count = this.activeFilters();
    return this.i18n.t('accounting.inventory.filters.summary', {
      filters:
        count === 0
          ? this.i18n.t('accounting.inventory.filters.none')
          : this.i18n.t('accounting.inventory.filters.active', { count }),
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
      slot: this.slotFor(entry.item.scope),
    };
  });

  /** The mascot in the item popup is happy with the pick and startled by a failed save. */
  protected readonly mascotMood = computed((): MascotMood => {
    if (this.saveError()) return 'oops';
    return this.selected() ? 'happy' : 'idle';
  });

  /** The chosen slot, while it is still free, with the name of its row. */
  protected readonly targetInfo = computed(() => {
    const target = this.target();
    if (!target || this.layout()[target.row][target.index] !== null) return null;
    this.i18n.lang();
    return {
      ...target,
      scope: this.i18n.t(this.sectionOfScope(target.row).labelKey),
    };
  });

  /** Scope of the item that would go into a slot now: the dragged one or the picked one. */
  private readonly incoming = computed<ItemScope | null>(() => {
    const dragging = this.dragging();
    if (dragging) return dragging;
    const selected = this.selected();
    return selected?.from === 'pool' ? selected.item.scope : null;
  });

  /**
   * Whether the item being moved fits a slot, so the slot lights up or dims; with nothing moving,
   * the chosen slot is the one lit.
   */
  protected slotState(row: BagRow, index: number): ItemSlotState {
    const scope = this.incoming();
    if (!scope) return this.isTarget(row, index) ? 'ready' : 'empty';
    return canEquipIn(scope, row) ? 'ready' : 'off';
  }

  protected isTarget(row: BagRow, index: number): boolean {
    const target = this.targetInfo();
    return target?.row === row && target.index === index;
  }

  /**
   * A free slot pressed with no item of the list picked becomes the chosen slot, or stops being
   * it when pressed again. With an item picked, the slot receives it instead (`placePicked`).
   */
  protected chooseSlot(row: BagRow, index: number): void {
    if (this.picked()?.from === 'pool' || this.layout()[row][index] !== null) return;
    this.notice.set(null);
    this.target.set(this.isTarget(row, index) ? null : { row, index });
  }

  /**
   * Double click on an available item: one unit goes to the chosen slot (or, with none chosen, to
   * the first free slot it fits). An item that does not fit the chosen row stays in the list and
   * the reason is read out.
   */
  protected quickEquip(item: AccountingItem): void {
    if (this.saving()) return;
    const slot = this.slotFor(item.scope);
    if (slot) {
      this.equipInto(item.id, slot);
    } else {
      this.notice.set(this.noSlotReason(item));
    }
  }

  /** Why an item has no slot to go to now: the chosen row is another one, or none is free. */
  protected noSlotReason(item: AccountingItem): string {
    this.i18n.lang();
    const target = this.targetInfo();
    if (target && !canEquipIn(item.scope, target.row)) {
      return this.i18n.t('accounting.inventory.doesNotFitTarget', {
        item: item.name,
        scope: target.scope,
      });
    }
    return this.i18n.t(
      isEquippable(item.scope)
        ? 'accounting.inventory.noFreeSlot'
        : 'accounting.inventory.notEquippable',
    );
  }

  protected isPicked(target: Picked): boolean {
    const picked = this.picked();
    if (picked?.from === 'pool' && target.from === 'pool') return picked.itemId === target.itemId;
    if (picked?.from === 'slot' && target.from === 'slot') {
      return picked.instanceId === target.instanceId;
    }
    return false;
  }

  /** Tapping an item picks it and opens its popup; tapping it again lets it go. */
  protected pickFromPool(item: AccountingItem): void {
    const again = this.isPicked({ from: 'pool', itemId: item.id });
    this.picked.set(again ? null : { from: 'pool', itemId: item.id });
  }

  protected pickFromSlot(instanceId: string): void {
    const again = this.isPicked({ from: 'slot', instanceId });
    this.picked.set(again ? null : { from: 'slot', instanceId });
  }

  /**
   * "Equipar": one free unit of the picked item goes to the first free slot it fits. The popup
   * follows the unit when it was the last one, and "Quitar" takes the place of the button.
   */
  protected equipPicked(): void {
    const selected = this.selected();
    if (selected?.from !== 'pool' || !selected.slot) return;
    this.equipInto(selected.item.id, selected.slot);
    this.focusPopup();
  }

  /** A free slot pressed while an item of the stock is picked receives one unit of it. */
  protected placePicked(row: BagRow, index: number): void {
    const picked = this.picked();
    if (picked?.from === 'pool') this.equipInto(picked.itemId, { row, index });
  }

  /** Double click on an equipped unit: it leaves its slot and goes back to the list. */
  protected quickRemove(instanceId: string): void {
    if (!this.saving()) this.remove(instanceId);
  }

  /** "Quitar" of the picked unit: the popup closes and focus goes to the list the unit is back in. */
  protected removePicked(): void {
    const picked = this.picked();
    if (picked?.from !== 'slot') return;
    this.remove(picked.instanceId);
    this.results()?.nativeElement.focus();
  }

  /** "Quitar": the unit leaves its slot and goes back to the stock. */
  protected remove(instanceId: string): void {
    if (!slotOf(this.layout(), instanceId)) return;
    if (this.isPicked({ from: 'slot', instanceId })) this.picked.set(null);
    this.stashMove.set({ direction: 'out' });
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
    drag: CdkDrag<SuitcaseDragData>,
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
  protected readonly canEnterPool = (drag: CdkDrag<SuitcaseDragData>): boolean =>
    drag.data.from === 'slot';

  protected dropOnSlot(event: CdkDragDrop<BagSlot, unknown, SuitcaseDragData>): void {
    const data = event.item.data;
    const slot = event.container.data;
    if (data.from === 'pool') {
      this.equipInto(data.itemId, slot);
      return;
    }
    const next = placeUnit(this.layout(), data.instanceId, data.scope, slot);
    if (next) this.commit(next);
  }

  protected dropOnPool(event: CdkDragDrop<unknown, unknown, SuitcaseDragData>): void {
    const data = event.item.data;
    if (data.from === 'slot') this.remove(data.instanceId);
  }

  /** Another filter, order or page redraws the list, so the picked item and its popup go. */
  protected setFilters(change: Partial<InventoryFilters>): void {
    this.closePopup();
    this.filters.update(filters => ({ ...filters, ...change }));
  }

  protected clearFilters(): void {
    this.closePopup();
    this.filters.set(NO_INVENTORY_FILTERS);
  }

  protected setSort(id: string | undefined): void {
    const sort = INVENTORY_SORTS.find(known => known === id);
    if (!sort) return;
    this.closePopup();
    this.sort.set(sort);
  }

  /** Another page: the list takes the focus, so a keyboard or screen reader starts on it. */
  protected changePage(page: number): void {
    this.closePopup();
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

  protected slotLabel(row: BagRow, item: AccountingItem | null, index = -1): string {
    this.i18n.lang();
    const scope = this.i18n.t(this.sectionOfScope(row).labelKey);
    if (item) return this.i18n.t('accounting.inventory.slotWith', { item: item.name, scope });
    return this.i18n.t(
      this.isTarget(row, index)
        ? 'accounting.inventory.chosenSlot'
        : 'accounting.inventory.emptySlot',
      { scope },
    );
  }

  /**
   * Keeps a page as large as the list: the columns its grid draws times the rows of tiles that fit
   * its height. Stacked on a small screen the list grows with its page, so the page stays fixed.
   */
  private fitPageToList(): void {
    const list = this.results()?.nativeElement;
    if (!list || typeof ResizeObserver === 'undefined') return;
    const fit = (): void => {
      if (window.matchMedia(STACKED_LAYOUT).matches) {
        this.pageSize.set(POOL_PAGE_SIZE);
        return;
      }
      const style = getComputedStyle(list);
      const columns = style.gridTemplateColumns.split(' ').filter(Boolean).length || 1;
      const gap = parseFloat(style.rowGap) || 0;
      const room =
        list.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      const drawn = list.querySelector('.drag')?.getBoundingClientRect().height ?? 0;
      const tile = drawn > 0 ? drawn : TILE_HEIGHT;
      const rows = Math.max(MIN_POOL_ROWS, Math.floor((room + gap) / (tile + gap)));
      this.pageSize.set(columns * rows);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(list);
    this.destroyRef.onDestroy(() => observer.disconnect());
  }

  /** Where an item of `scope` goes now: the chosen slot (or the next free one of its row) when
   * there is one, else the first free slot it fits; `null` when it does not fit. */
  private slotFor(scope: ItemScope): BagSlot | null {
    const target = this.targetInfo();
    if (!target) return firstFreeSlot(this.layout(), scope);
    return canEquipIn(scope, target.row) ? freeSlotFrom(this.layout(), target) : null;
  }

  /** Option of a filter menu with the free units it matches, e.g. "Prácticos (3)". */
  private optionLabel(label: string, count = 0): string {
    return this.i18n.t('accounting.inventory.filters.option', { label, count });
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
    // The chosen slot is taken: the next free one of its row stays chosen for the next item.
    const target = this.target();
    if (target?.row === slot.row && target.index === slot.index) {
      this.target.set(freeSlotFrom(next, slot));
    }
    this.notice.set(null);
    this.stashMove.set({ direction: 'in' });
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
