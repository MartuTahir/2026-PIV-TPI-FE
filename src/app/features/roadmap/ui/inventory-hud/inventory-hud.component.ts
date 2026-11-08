import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';

import { RegionalFormatService } from '../../../../core/format';
import { GenericButton, GenericCallout, GenericEmptyState } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import type { AccountingItem } from '../../../accounting/data-access/accounting.models';
import {
  canPickMore,
  differsFrom,
  dropUnit,
  equippableStacks,
  equippedIds,
  equippedStrays,
  fitsFilter,
  heldScopes,
  isBackpackFull,
  pickedUnits,
  pressRemoves,
  pressStack,
  sameSelection,
  type EquipmentFilter,
  type EquipmentSelection,
} from '../../data-access/inventory/inventory-equipment';
import type { InventoryView } from '../../data-access/inventory/inventory.models';
import { InventoryBoardComponent } from '../inventory-board/inventory-board.component';
import {
  InventoryDockComponent,
  type ChosenStack,
} from '../inventory-dock/inventory-dock.component';

/**
 * Inventory HUD (T-40.3): the backpack of the student and the team they equip from it.
 *
 * Presentational: it receives a whole {@link InventoryView} and only reports intents (refresh and
 * equip). The picks the student makes before equipping are the only state it keeps. Loading,
 * errors and the call that saves the equipment belong to the container page.
 *
 * Reuses `app-lives` for the hearts, and the item tile, the grouping of units and the nine-unit
 * limit of the backpack of Accounting, so both screens look and behave the same.
 */
@Component({
  selector: 'app-inventory-hud',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TPipe,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    InventoryBoardComponent,
    InventoryDockComponent,
  ],
  templateUrl: './inventory-hud.component.html',
  styleUrl: './inventory-hud.component.css',
})
export class InventoryHudComponent {
  readonly view = input.required<InventoryView>();

  /**
   * Maximum lives of the course, as Accounting reports it (PAR-12, set by Backoffice). `null`
   * while it is unknown: the HUD then shows the current lives without a maximum instead of
   * inventing one.
   */
  readonly maxLives = input<number | null>(null);

  /** Titles of the challenges holding a reserved life, when the page could name them. */
  readonly reservedIn = input<readonly string[]>([]);

  /** True while the picks are being saved. */
  readonly saving = input(false);

  /**
   * How many saves have ended, whatever each one answered. The page counts them: a save can end
   * as fast as it began, so the end cannot be told from `saving` going down.
   */
  readonly savesEnded = input(0);

  /** Dictionary key of the reason the last save failed, or `null`. */
  readonly equipError = input<string | null>(null);

  /** Re-read the inventory, offered inside the stale notice. */
  readonly refresh = output<void>();

  /** The student asked to equip exactly these instances: the whole selection, not a change. */
  readonly equip = output<readonly string[]>();

  private readonly regional = inject(RegionalFormatService);

  /** Type of challenge the backpack is narrowed to (`ANY`: all of it). */
  protected readonly filter = signal('ANY');
  protected readonly query = signal('');

  /** Items that can be equipped, with their units. */
  protected readonly stacks = computed(() => equippableStacks(this.view().items));

  /** Units in use in a challenge: they keep their slot, so they count against the nine. */
  private readonly held = computed(() => heldScopes(this.view().items));

  /** What is equipped now. It only changes when its content does, not with every new view. */
  private readonly equipped = computed(() => equippedIds(this.view().items), {
    equal: sameSelection,
  });

  /**
   * Instances picked: what is equipped, until the student changes it. They start again when what
   * is equipped really changes or when a save ends, whatever it answered; a new read with the same
   * equipped (a retry of the read, for example) keeps what the student picked and did not save.
   */
  protected readonly selection = linkedSignal<
    { equipped: EquipmentSelection; saves: number },
    EquipmentSelection
  >({
    source: () => ({ equipped: this.equipped(), saves: this.savesEnded() }),
    computation: source => source.equipped,
  });

  /** Out-of-date data cannot be the base of a save: the whole selection would replace the real one. */
  protected readonly locked = computed(() => this.view().stale);

  private readonly type = computed(() => this.filter() as EquipmentFilter);

  /** Items shown on the board: those of the chosen type that match the search. */
  protected readonly visible = computed(() => {
    const query = this.query().trim().toLowerCase();
    return this.stacks().filter(
      stack =>
        fitsFilter(stack, this.type()) && (!query || stack.name.toLowerCase().includes(query)),
    );
  });

  /** Items that cannot take one more unit because the backpack is full. */
  protected readonly blocked = computed(
    () =>
      new Set(
        this.visible()
          .filter(
            stack =>
              pickedUnits(stack, this.selection()) === 0 &&
              !canPickMore(stack, this.selection(), this.stacks(), this.held()),
          )
          .map(stack => stack.id),
      ),
  );

  /** Items whose next press takes them out of the team, so the tooltip does not say "add". */
  protected readonly removing = computed(
    () =>
      new Set(
        this.visible()
          .filter(stack => pressRemoves(stack, this.selection(), this.stacks(), this.held()))
          .map(stack => stack.id),
      ),
  );

  protected readonly full = computed(() =>
    isBackpackFull(this.selection(), this.stacks(), this.held()),
  );

  /** Equipped items the backpack cannot list (a scope with no row): shown in the team to remove. */
  private readonly strays = computed(() => equippedStrays(this.view().items));

  /**
   * The whole team, whatever the type of challenge or the search say: the save replaces
   * everything that is equipped, so nothing equipped may stay out of sight.
   */
  protected readonly chosen = computed<ChosenStack[]>(() =>
    [...this.stacks(), ...this.strays()]
      .map(stack => ({ stack, count: pickedUnits(stack, this.selection()) }))
      .filter(entry => entry.count > 0),
  );

  /**
   * Units of the backpack picked: what the button and the limit of nine count. Equipped units of
   * a scope with no row are listed in the team to be removed, but they are not part of the backpack.
   */
  protected readonly total = computed(() =>
    this.stacks().reduce((sum, stack) => sum + pickedUnits(stack, this.selection()), 0),
  );

  protected readonly dirty = computed(() => differsFrom(this.selection(), this.equipped()));

  protected readonly hasItems = computed(() => this.stacks().length > 0);

  /**
   * When Accounting last answered, with the system format and time zone (HU-16 CA3): the stale notice tells how
   * old the data is in words, not as the raw ISO instant the backend sends.
   */
  protected readonly lastReadAt = computed(() => {
    const raw = this.view().retrievedAt;
    return this.regional.dateTime(raw);
  });

  protected pick(stack: AccountingItem): void {
    if (this.locked() || this.saving()) return;
    this.selection.set(pressStack(stack, this.selection(), this.stacks(), this.held()).selection);
  }

  protected drop(stack: AccountingItem): void {
    if (this.locked() || this.saving()) return;
    this.selection.set(dropUnit(stack, this.selection()));
  }

  protected save(): void {
    if (this.locked() || this.saving() || !this.dirty()) return;
    this.equip.emit([...this.selection()]);
  }
}
