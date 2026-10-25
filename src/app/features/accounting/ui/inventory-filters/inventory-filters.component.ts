import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import {
  GenericButton,
  GenericCheckbox,
  GenericIcon,
  GenericPopover,
  GenericRadioGroup,
  GenericSearchField,
} from '@2026-p4-fe/ui';
import type { GenericRadioOption } from '@2026-p4-fe/ui';

import type { InventoryFilters, InventorySort } from '../../data-access/inventory-filters';
import { TPipe } from '../../../../core/i18n';

/** One checkbox of a filter menu, with the free units it matches in its label. */
export interface FilterMenuOption {
  value: string;
  label: string;
}

/** A filter of the available items: a group of checkboxes of the filters menu. */
export interface FilterMenu {
  id: 'scopes' | 'kinds';
  label: string;
  /** Checkbox that clears the filter, e.g. "Todos los tipos". */
  anyLabel: string;
  options: FilterMenuOption[];
}

/**
 * Toolbar of the available items: the search, and beside it a menu with the scope and type
 * filters, "only what fits now", the order and "Limpiar filtros". It reports every change; the
 * inventory keeps the filters and the order.
 */
@Component({
  selector: 'app-inventory-filters',
  imports: [
    TPipe,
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
  /** What the trigger of the menu says: how many filters are on and the order in use. */
  readonly summary = input.required<string>();
  readonly hasFilters = input(false);

  readonly filtersChange = output<Partial<InventoryFilters>>();
  readonly sortChange = output<string | undefined>();
  readonly cleared = output<void>();

  protected isFiltered(menu: FilterMenu['id'], value: string): boolean {
    return this.filters()[menu].includes(value);
  }

  /** The "Todos" checkbox of a filter menu: the filter stops narrowing the list. */
  protected clearMenu(menu: FilterMenu['id']): void {
    this.filtersChange.emit({ [menu]: [] });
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
