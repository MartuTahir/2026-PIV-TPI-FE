import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericIcon,
  GenericItemIcon,
  GenericItemSlot,
  GenericSearchField,
} from '@2026-p4-fe/ui';

import { countUnits, filterByName } from '../../data-access/accounting-stock';
import { ITEM_SCOPE_SECTIONS } from '../../data-access/accounting.models';
import type {
  AccountingItem,
  CourseAccounting,
  ItemScope,
  ItemScopeSection,
} from '../../data-access/accounting.models';
import { AccountingBackpackComponent } from '../accounting-backpack/accounting-backpack.component';
import { AccountingItemSlotComponent } from '../accounting-item-slot/accounting-item-slot.component';
import { I18nPort, TPipe } from '../../../../core/i18n';

/** Scopes that always get a compartment in the suitcase, even with nothing equipped. */
const MAIN_SCOPES: readonly ItemScope[] = ['ALL', 'PRACTICAL_ONLY', 'THEORETICAL_ONLY'];

/**
 * Inventory screen of one course, read only. On the left, the suitcase of the course with a
 * compartment per scope holding the equipped items, and the ones a challenge in progress
 * reserved. On the right, the item the student picked and the available items by scope, each
 * group with its own search. Equipping from here waits for the Accounting endpoint.
 */
@Component({
  selector: 'app-economy-inventory',
  imports: [
    TPipe,
    GenericBadge,
    GenericIcon,
    GenericItemIcon,
    GenericItemSlot,
    GenericSearchField,
    AccountingBackpackComponent,
    AccountingItemSlotComponent,
  ],
  templateUrl: './economy-inventory.component.html',
  styleUrl: './economy-inventory.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EconomyInventoryComponent {
  readonly course = input.required<CourseAccounting>();

  private readonly i18n = inject(I18nPort);

  /** A computed so the resets below only follow the id, not every refresh of the course. */
  private readonly courseId = computed(() => this.course().courseId);

  /** The picked item id; it resets when the student moves to another course. */
  protected readonly pickedId = linkedSignal<string, string | null>({
    source: this.courseId,
    computation: () => null,
  });

  /** Search text of each group of available items. */
  protected readonly queries = signal<Partial<Record<ItemScope, string>>>({});

  protected readonly equippedCount = computed(() => countUnits(this.course().equippedItems));

  protected readonly backpackLabel = computed(() => {
    this.i18n.lang();
    return this.i18n.t('accounting.inventory.backpackOf', { course: this.course().courseName });
  });
  protected readonly equippedLabel = computed(() => {
    this.i18n.lang();
    const count = this.equippedCount();
    const key = count === 1 ? 'equippedOne' : 'equippedOther';
    return this.i18n.t(`accounting.inventory.${key}`, { count });
  });

  /** One compartment per main scope, plus any other scope that has equipped items. */
  protected readonly compartments = computed(() => {
    const equipped = this.course().equippedItems;
    return ITEM_SCOPE_SECTIONS.map(section => ({
      section,
      items: equipped.filter(item => item.scope === section.scope),
    })).filter(group => MAIN_SCOPES.includes(group.section.scope) || group.items.length > 0);
  });

  /** Every scope with a group; the unknown one only when some item has it. */
  protected readonly sections = computed(() =>
    ITEM_SCOPE_SECTIONS.filter(
      section =>
        section.scope !== 'OTHER' ||
        this.course().unlockedItems.some(item => item.scope === 'OTHER'),
    ),
  );

  /** Available items by scope, each group narrowed by its own search. */
  protected readonly visibleByScope = computed(() => {
    const queries = this.queries();
    const items = this.course().unlockedItems;
    return Object.fromEntries(
      ITEM_SCOPE_SECTIONS.map(section => [
        section.scope,
        filterByName(
          items.filter(item => item.scope === section.scope),
          queries[section.scope] ?? '',
        ),
      ]),
    ) as Record<ItemScope, AccountingItem[]>;
  });

  /** Units available of each scope, before the search. */
  protected readonly availableByScope = computed(() => {
    const items = this.course().unlockedItems;
    return Object.fromEntries(
      ITEM_SCOPE_SECTIONS.map(section => [
        section.scope,
        countUnits(items.filter(item => item.scope === section.scope)),
      ]),
    ) as Record<ItemScope, number>;
  });

  /** The picked item while the course still has it, in any state. */
  protected readonly selected = computed<AccountingItem | null>(() => {
    const id = this.pickedId();
    const { unlockedItems, equippedItems, reservedItems } = this.course();
    return (
      [...unlockedItems, ...equippedItems, ...reservedItems].find(item => item.id === id) ?? null
    );
  });

  protected queryOf(scope: ItemScope): string {
    return this.queries()[scope] ?? '';
  }

  protected search(scope: ItemScope, query: string): void {
    this.queries.update(queries => ({ ...queries, [scope]: query }));
  }

  protected pick(item: AccountingItem): void {
    this.pickedId.set(this.pickedId() === item.id ? null : item.id);
  }

  /** How the scope of an item is named; an unknown scope reads as the last, "other" one. */
  protected sectionOf(item: AccountingItem): ItemScopeSection {
    return (
      ITEM_SCOPE_SECTIONS.find(section => section.scope === item.scope) ??
      ITEM_SCOPE_SECTIONS[ITEM_SCOPE_SECTIONS.length - 1]
    );
  }

  /** Accessible name of an empty compartment, in the active language. */
  protected emptyLabel(section: ItemScopeSection): string {
    this.i18n.lang();
    return this.i18n.t('accounting.inventory.emptySlot', {
      scope: this.i18n.t(section.labelKey),
    });
  }
}
