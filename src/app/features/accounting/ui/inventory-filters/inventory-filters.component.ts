import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCheckbox,
  GenericIcon,
  GenericPopover,
  GenericRadioGroup,
  GenericSearchField,
} from '@2026-p4-fe/ui';
import type { GenericRadioOption } from '@2026-p4-fe/ui';

import type {
  InventoryFacet,
  InventoryFilters,
  InventorySort,
} from '../../data-access/inventory-filters';
import { TPipe } from '../../../../core/i18n';

/** One checkbox of a filter menu, with the items it would list in its label. */
export interface FilterMenuOption {
  value: string;
  label: string;
  /** Draws a subtle line above the option, to split it from the ones before. */
  dividerBefore: boolean;
}

/** A filter of the available items: a group of checkboxes of the filters menu. Nothing checked
 * means the group does not narrow the list. */
export interface FilterMenu {
  id: InventoryFacet;
  label: string;
  options: FilterMenuOption[];
}

/**
 * Toolbar of the available items: the search, and beside it a menu with the scope and type
 * filters, the order and "Limpiar filtros". It reports every change; the inventory keeps the
 * filters and the order.
 */
@Component({
  selector: 'app-inventory-filters',
  imports: [
    TPipe,
    GenericBadge,
    GenericButton,
    GenericCheckbox,
    GenericIcon,
    GenericPopover,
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
  /** Accessible name of the menu trigger: "Filtros", plus how many are checked when some are. */
  readonly triggerLabel = input.required<string>();
  /** Options checked in the menu, shown as a badge on the trigger. */
  readonly activeCount = input(0);
  readonly hasFilters = input(false);

  readonly filtersChange = output<Partial<InventoryFilters>>();
  readonly sortChange = output<string | undefined>();
  readonly cleared = output<void>();

  protected isFiltered(menu: FilterMenu['id'], value: string): boolean {
    return this.filters()[menu].includes(value);
  }

  /** A checkbox of a filter menu: adds or takes out its value, keeping the menu order. */
  protected toggle(menu: FilterMenu, value: string, checked: boolean): void {
    const current = this.filters()[menu.id];
    const next = menu.options
      .map(option => option.value)
      .filter(known => (known === value ? checked : current.includes(known)));
    this.filtersChange.emit({ [menu.id]: next });
  }
}
