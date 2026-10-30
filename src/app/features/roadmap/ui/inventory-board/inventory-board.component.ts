import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
} from '@angular/core';

import {
  GenericEmptyState,
  GenericSearchField,
  GenericSegmented,
  GenericTooltip,
  GenericTooltipContent,
  type GenericSegmentedOption,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import type { AccountingItem } from '../../../accounting/data-access/accounting.models';
import { kindOf } from '../../../accounting/data-access/inventory-filters';
import { AccountingItemSlotComponent } from '../../../accounting/ui/accounting-item-slot/accounting-item-slot.component';
import {
  pickedUnits,
  type EquipmentSelection,
} from '../../data-access/inventory/inventory-equipment';

/** Types with a text of what they do, the same ones the backpack of Accounting describes. */
const DESCRIBED_KINDS: readonly string[] = ['SHIELD', 'LIFE', 'BOOST_XP', 'BOOST_COINS'];

/** Types of challenge the student can narrow the backpack to, in display order. */
const TYPE_VALUES = ['PRACTICAL_ONLY', 'THEORETICAL_ONLY', 'NO_EXAMS'] as const;

/**
 * The backpack of the student: every item they can equip as a kit item tile, the same one the
 * backpack of Accounting draws, with a search field. Hovering or focusing a tile tells what the
 * item does; pressing it asks to pick one more unit (or to take it out). Purely presentational:
 * the selection and the rules to change it belong to the HUD.
 */
@Component({
  selector: 'app-inventory-board',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AccountingItemSlotComponent,
    GenericEmptyState,
    GenericSearchField,
    GenericSegmented,
    GenericTooltip,
    GenericTooltipContent,
    TPipe,
  ],
  host: { '(click)': 'releasePointerFocus($event)' },
  templateUrl: './inventory-board.component.html',
  styleUrl: './inventory-board.component.css',
})
export class InventoryBoardComponent {
  /** Items to draw, already narrowed by the type of challenge and the search. */
  readonly stacks = input.required<readonly AccountingItem[]>();

  /** Instances picked to be equipped, whether or not their items are drawn now. */
  readonly selection = input.required<EquipmentSelection>();

  /** Ids of the items that cannot take one more unit because the backpack is full. */
  readonly blocked = input<ReadonlySet<string>>(new Set());

  /** Ids of the items whose next press takes them out of the team. */
  readonly removing = input<ReadonlySet<string>>(new Set());

  /** True while the data may be out of date: nothing can be picked then. */
  readonly locked = input(false);

  /** What the student typed in the search field. */
  readonly query = model('');

  /** Type of challenge the backpack is narrowed to (`ANY` for none). */
  readonly filter = model('ANY');

  /** The student pressed an item. */
  readonly pressed = output<AccountingItem>();

  private readonly i18n = inject(I18nPort);
  private readonly document = inject(DOCUMENT);

  protected readonly units = computed(() =>
    this.stacks().reduce((sum, stack) => sum + stack.quantity, 0),
  );

  protected readonly typeOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'ANY', label: this.i18n.t('inventoryRm.board.typeAny') },
      ...TYPE_VALUES.map(value => ({
        value,
        label: this.i18n.t(`accounting.scopes.${value}.label`),
      })),
    ];
  });

  protected picked(stack: AccountingItem): number {
    return pickedUnits(stack, this.selection());
  }

  /**
   * The tooltip of the kit opens with the focus as well as with the pointer, and a tile keeps the
   * focus a mouse press gives it, so the tooltip would stay open after the pointer left. A press
   * with the pointer (`detail` above 0) gives the focus back; one with the keyboard (Enter or
   * Space, `detail` 0) keeps it, so a keyboard user does not lose their place.
   */
  protected releasePointerFocus(event: MouseEvent): void {
    const active = this.document.activeElement;
    if (event.detail > 0 && active instanceof HTMLElement && active.closest('generic-item-tile')) {
      active.blur();
    }
  }

  protected press(stack: AccountingItem): void {
    if (!this.locked()) this.pressed.emit(stack);
  }

  protected scopeLabel(stack: AccountingItem): string {
    this.i18n.lang();
    return this.i18n.t(`accounting.scopes.${stack.scope}.label`);
  }

  /** What the item does: its own text, else the one of its type; `null` when there is none. */
  protected description(stack: AccountingItem): string | null {
    if (stack.description) return stack.description;
    this.i18n.lang();
    const kind = kindOf(stack);
    return DESCRIBED_KINDS.includes(kind)
      ? this.i18n.t(`accounting.inventory.kindDescriptions.${kind}`)
      : null;
  }

  /** Uses left of a multi-use item, e.g. "1 de 2 usos"; `null` for an item used once. */
  protected uses(stack: AccountingItem): string | null {
    const max = stack.maxCharges ?? 1;
    if (max <= 1 || stack.remainingUses === undefined) return null;
    this.i18n.lang();
    return this.i18n.t('accounting.inventory.uses', { left: stack.remainingUses, max });
  }
}
