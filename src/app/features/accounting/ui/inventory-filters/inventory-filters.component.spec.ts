import { ComponentFixture, TestBed } from '@angular/core/testing';

import { NO_INVENTORY_FILTERS } from '../../data-access/inventory-filters';
import type { InventoryFilters } from '../../data-access/inventory-filters';
import { InventoryFiltersComponent } from './inventory-filters.component';
import type { FilterMenu } from './inventory-filters.component';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

const SCOPES: FilterMenu = {
  id: 'scopes',
  label: 'Tipo de desafío',
  options: [
    { value: 'PRACTICAL_ONLY', label: 'Prácticos (1)', dividerBefore: false },
    { value: 'THEORETICAL_ONLY', label: 'Teóricos (2)', dividerBefore: true },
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
   * Opens the menu, if closed, and returns its checkbox inputs in order, one per option. The
   * panel opens in an overlay, outside the component.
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
    fixture.componentRef.setInput('triggerLabel', 'Filtros');
    changes = [];
    fixture.componentInstance.filtersChange.subscribe(change => changes.push(change));
    show(NO_INVENTORY_FILTERS);
  });

  it('adds a checked option keeping the order of the menu', () => {
    show({ ...NO_INVENTORY_FILTERS, scopes: ['THEORETICAL_ONLY'] });

    boxes()[0].click();

    expect(changes.at(-1)).toEqual({ scopes: ['PRACTICAL_ONLY', 'THEORETICAL_ONLY'] });
  });

  it('takes out an option that was checked', () => {
    show({ ...NO_INVENTORY_FILTERS, scopes: ['PRACTICAL_ONLY', 'THEORETICAL_ONLY'] });

    boxes()[0].click();

    expect(changes.at(-1)).toEqual({ scopes: ['THEORETICAL_ONLY'] });
  });

  it('offers one checkbox per option, with no "Todos" box nor "fits now" box', () => {
    expect(boxes().length).toBe(2);
  });

  it('splits only the option marked with a line, which is not announced', () => {
    boxes();
    const options = Array.from(
      document.querySelectorAll<HTMLElement>('.filter-options generic-checkbox'),
    );

    expect(options.map(option => option.classList.contains('divided'))).toEqual([false, true]);
  });

  it('shows the count of checked options as a badge on the trigger, only when there are some', () => {
    expect(host.querySelector('.filter-trigger generic-badge')).toBeNull();

    fixture.componentRef.setInput('activeCount', 2);
    fixture.detectChanges();

    expect(host.querySelector('.filter-trigger generic-badge')?.textContent?.trim()).toBe('2');
  });
});
