import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCheckbox,
  GenericRadioGroup,
  GenericSearchField,
} from '@2026-p4-fe/ui';
import type { GenericRadioOption } from '@2026-p4-fe/ui';

import { hasInventoryFilters } from '../../data-access/inventory-filters';
import type {
  InventoryFacet,
  InventoryFilters,
  InventorySort,
} from '../../data-access/inventory-filters';
import { TPipe } from '../../../../core/i18n';

/** One checkbox of a group, with the items it would list. */
export interface FilterMenuOption {
  value: string;
  label: string;
  count: number;
}

/** A filter of the available items: a titled group of checkboxes. Nothing checked means the group
 * does not narrow the list; each option says how many items it would list. */
export interface FilterMenu {
  id: InventoryFacet;
  label: string;
  options: FilterMenuOption[];
}

/**
 * Filters of the available items: the search on top with a "Filtros" button beside it that
 * opens, on the right of the list, a column with each filter under its own title, the order and
 * "Limpiar filtros". The list goes inside it, so the column and the list share the height of the card. It
 * reports every change; the inventory keeps the filters and the order.
 */
@Component({
  selector: 'app-inventory-filters',
  imports: [
    TPipe,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCheckbox,
    GenericRadioGroup,
    GenericSearchField,
  ],
  templateUrl: './inventory-filters.component.html',
  styleUrl: './inventory-filters.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InventoryFiltersComponent {
  readonly filters = input.required<InventoryFilters>();
  readonly menus = input.required<FilterMenu[]>();
  readonly sortOptions = input.required<GenericRadioOption[]>();
  readonly sort = input.required<InventorySort>();
  /** Items the filters leave, for the count a screen reader announces. */
  readonly total = input.required<number>();

  readonly filtersChange = output<Partial<InventoryFilters>>();
  readonly sortChange = output<string | undefined>();
  readonly cleared = output<void>();

  /** Whether the column of filters is shown; the list takes the whole width while it is closed. */
  protected readonly open = signal(false);
  protected readonly hasFilters = computed(() => hasInventoryFilters(this.filters()));
  /** Checked scopes and types, for the button to say how many are on. The search is not counted. */
  protected readonly activeCount = computed(
    () => this.filters().scopes.length + this.filters().kinds.length,
  );

  protected toggleColumn(): void {
    this.open.update(open => !open);
  }

  protected isPicked(menu: FilterMenu['id'], value: string): boolean {
    return this.filters()[menu].includes(value);
  }

  /** A checkbox of a group: adds or takes out its value, keeping the order of the group. */
  protected toggle(menu: FilterMenu, value: string, checked: boolean): void {
    const current = this.filters()[menu.id];
    const next = menu.options
      .map(option => option.value)
      .filter(known => (known === value ? checked : current.includes(known)));
    this.filtersChange.emit({ [menu.id]: next });
  }
}
