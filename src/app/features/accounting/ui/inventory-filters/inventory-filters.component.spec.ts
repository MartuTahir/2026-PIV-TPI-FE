import { ComponentFixture, TestBed } from '@angular/core/testing';

import { NO_INVENTORY_FILTERS } from '../../data-access/inventory-filters';
import type { InventoryFilters } from '../../data-access/inventory-filters';
import { InventoryFiltersComponent } from './inventory-filters.component';
import type { FilterMenu } from './inventory-filters.component';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

const SCOPES: FilterMenu = {
  id: 'scopes',
  label: 'Tipo de desafío',
  anyLabel: 'Todos los desafíos',
  options: [
    { value: 'PRACTICAL_ONLY', label: 'Prácticos (1)' },
    { value: 'THEORETICAL_ONLY', label: 'Teóricos (2)' },
  ],
};

describe('InventoryFiltersComponent', () => {
  let fixture: ComponentFixture<InventoryFiltersComponent>;
  let host: HTMLElement;
  /** Every change the toolbar reported, in order. */
  let changes: Partial<InventoryFilters>[];

  const show = (filters: InventoryFilters): void => {
    fixture.componentRef.setInput('filters', filters);
    fixture.detectChanges();
  };
  /**
   * Opens the menu, if closed, and returns its checkbox inputs in order: "Todos", each option,
   * then "only what fits now". The panel opens in an overlay, outside the component.
   */
  const boxes = (): HTMLInputElement[] => {
    const trigger = host.querySelector<HTMLButtonElement>('.toolbar .tpi-popover-trigger');
    if (trigger?.getAttribute('aria-expanded') !== 'true') {
      trigger?.click();
      fixture.detectChanges();
    }
    return Array.from(
      document.querySelectorAll<HTMLInputElement>('.filter-options generic-checkbox input'),
    );
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideSpanishI18n()],
      imports: [InventoryFiltersComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(InventoryFiltersComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('menus', [SCOPES]);
    fixture.componentRef.setInput('sortOptions', [{ value: 'name', label: 'Nombre' }]);
    fixture.componentRef.setInput('sort', 'name');
    fixture.componentRef.setInput('summary', 'Sin filtros · Nombre');
    changes = [];
    fixture.componentInstance.filtersChange.subscribe(change => changes.push(change));
    show(NO_INVENTORY_FILTERS);
  });

  it('adds a checked option keeping the order of the menu', () => {
    show({ ...NO_INVENTORY_FILTERS, scopes: ['THEORETICAL_ONLY'] });

    boxes()[1].click();

    expect(changes.at(-1)).toEqual({ scopes: ['PRACTICAL_ONLY', 'THEORETICAL_ONLY'] });
  });

  it('clears the filter from its "Todos" checkbox', () => {
    show({ ...NO_INVENTORY_FILTERS, scopes: ['THEORETICAL_ONLY'] });

    boxes()[0].click();

    expect(changes.at(-1)).toEqual({ scopes: [] });
  });
});
