import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { GenericSearchField } from '@2026-p4-fe/ui';

import { NO_INVENTORY_FILTERS } from '../../data-access/inventory-filters';
import type { InventoryFilters } from '../../data-access/inventory-filters';
import { InventoryFiltersComponent } from './inventory-filters.component';
import type { FilterMenu } from './inventory-filters.component';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

const SCOPES: FilterMenu = {
  id: 'scopes',
  label: 'Dónde sirve',
  options: [
    { value: 'PRACTICAL_ONLY', label: 'Prácticos', count: 1 },
    { value: 'THEORETICAL_ONLY', label: 'Teóricos', count: 2 },
  ],
};
const KINDS: FilterMenu = {
  id: 'kinds',
  label: 'Tipo',
  options: [{ value: 'SHIELD', label: 'Escudos', count: 3 }],
};

describe('InventoryFiltersComponent', () => {
  let fixture: ComponentFixture<InventoryFiltersComponent>;
  let host: HTMLElement;
  /** Every change the filters reported, in order. */
  let changes: Partial<InventoryFilters>[];
  let sorts: (string | undefined)[];
  let clears: number;

  const show = (filters: InventoryFilters): void => {
    fixture.componentRef.setInput('filters', filters);
    fixture.detectChanges();
  };
  /** The checkboxes of the nth group, in order. */
  const boxes = (group: number): HTMLInputElement[] =>
    Array.from(
      host
        .querySelectorAll('.group')
        [group]?.querySelectorAll<HTMLInputElement>('generic-checkbox input') ?? [],
    );
  const toggleButton = (): HTMLButtonElement =>
    host.querySelector<HTMLButtonElement>('.top button')!;
  /** Presses "Aplicar filtros", which shows or hides the column. */
  const pressToggle = (): void => {
    toggleButton().click();
    fixture.detectChanges();
  };
  const clearButton = (): HTMLButtonElement | null =>
    host.querySelector<HTMLButtonElement>('aside generic-button button');

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideSpanishI18n()],
      imports: [InventoryFiltersComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(InventoryFiltersComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('menus', [SCOPES, KINDS]);
    fixture.componentRef.setInput('sortOptions', [
      { value: 'name', label: 'Nombre' },
      { value: 'units', label: 'Más unidades' },
    ]);
    fixture.componentRef.setInput('sort', 'name');
    fixture.componentRef.setInput('total', 4);
    changes = [];
    sorts = [];
    clears = 0;
    fixture.componentInstance.filtersChange.subscribe(change => changes.push(change));
    fixture.componentInstance.sortChange.subscribe(sort => sorts.push(sort));
    fixture.componentInstance.cleared.subscribe(() => clears++);
    show(NO_INVENTORY_FILTERS);
  });

  it('puts each filter under its own title in a column named for the inventory', () => {
    pressToggle();
    const titles = Array.from(host.querySelectorAll('.group legend')).map(legend =>
      legend.textContent?.trim(),
    );

    expect(host.querySelector('aside.filters')?.getAttribute('aria-label')).toBe(
      'Filtros del inventario',
    );
    expect(titles).toEqual(['Dónde sirve', 'Tipo']);
    expect(
      host.querySelector('generic-popover, generic-filter-chips, app-list-filter-bar'),
    ).toBeNull();
  });

  it('keeps the column closed until the student presses "Aplicar filtros"', () => {
    expect(host.querySelector('aside.filters')).toBeNull();
    expect(host.querySelector('generic-checkbox')).toBeNull();
    expect(toggleButton().textContent?.trim()).toBe('Aplicar filtros');
    expect(toggleButton().getAttribute('aria-expanded')).toBe('false');

    pressToggle();

    const column = host.querySelector('aside.filters');
    expect(column).not.toBeNull();
    expect(toggleButton().getAttribute('aria-expanded')).toBe('true');
    expect(toggleButton().getAttribute('aria-controls')).toBe(column?.id ?? null);

    pressToggle();

    expect(host.querySelector('aside.filters')).toBeNull();
  });

  it('says in the button how many scopes and types are checked, not counting the search', () => {
    show({ ...NO_INVENTORY_FILTERS, query: 'caja' });
    expect(toggleButton().textContent?.trim()).toBe('Aplicar filtros');
    expect(toggleButton().getAttribute('aria-label')).toBeNull();
    expect(host.querySelector('.top generic-badge')).toBeNull();

    show({ ...NO_INVENTORY_FILTERS, scopes: ['PRACTICAL_ONLY'], kinds: ['SHIELD'] });
    expect(toggleButton().getAttribute('aria-label')).toBe('Aplicar filtros (2)');
    expect(host.querySelector('.top generic-badge')?.textContent?.trim()).toBe('2');
    expect(
      host.querySelector('.top generic-badge')?.parentElement?.getAttribute('aria-hidden'),
    ).toBe('true');
  });

  it('says how many items each option would list', () => {
    pressToggle();
    const labels = Array.from(host.querySelectorAll('.group generic-checkbox')).map(box =>
      (box.textContent ?? '').replace(/\s+/g, ' ').trim(),
    );

    expect(labels).toEqual(['Prácticos (1)', 'Teóricos (2)', 'Escudos (3)']);
  });

  it('reports the search as the student types', () => {
    fixture.debugElement
      .query(By.directive(GenericSearchField))
      .triggerEventHandler('valueChange', 'caja');

    expect(changes.at(-1)).toEqual({ query: 'caja' });
  });

  it('adds a checked option keeping the order of its group', () => {
    pressToggle();
    show({ ...NO_INVENTORY_FILTERS, scopes: ['THEORETICAL_ONLY'] });

    boxes(0)[0].click();

    expect(changes.at(-1)).toEqual({ scopes: ['PRACTICAL_ONLY', 'THEORETICAL_ONLY'] });
  });

  it('takes out an option that was checked', () => {
    pressToggle();
    show({ ...NO_INVENTORY_FILTERS, scopes: ['PRACTICAL_ONLY', 'THEORETICAL_ONLY'] });

    boxes(0)[0].click();

    expect(changes.at(-1)).toEqual({ scopes: ['THEORETICAL_ONLY'] });
  });

  it('shows as checked the options that are in the filters', () => {
    pressToggle();
    show({ ...NO_INVENTORY_FILTERS, scopes: ['THEORETICAL_ONLY'], kinds: ['SHIELD'] });

    expect(boxes(0).map(box => box.checked)).toEqual([false, true]);
    expect(boxes(1).map(box => box.checked)).toEqual([true]);
  });

  it('offers "Limpiar filtros" only when something narrows the list, search included', () => {
    pressToggle();
    expect(clearButton()?.disabled).toBe(true);

    show({ ...NO_INVENTORY_FILTERS, query: 'caja' });
    expect(clearButton()?.disabled).toBe(false);

    clearButton()?.click();
    expect(clears).toBe(1);
  });

  it('offers the order as radios under a visible title and reports the pick', () => {
    pressToggle();
    const radios = Array.from(host.querySelectorAll<HTMLInputElement>('generic-radio-group input'));

    expect(host.querySelector('generic-radio-group')?.textContent).toContain('Ordenar por');
    expect(radios.map(radio => radio.value)).toEqual(['name', 'units']);

    radios[1].click();

    expect(sorts).toEqual(['units']);
  });

  it('says how many items are left in one result count for screen readers', () => {
    const counts = host.querySelectorAll('[role="status"]');

    expect(counts.length).toBe(1);
    expect(counts[0].classList.contains('tpi-sr-only')).toBe(true);
    expect(counts[0].textContent?.trim()).toBe('4 resultados');

    fixture.componentRef.setInput('total', 1);
    fixture.detectChanges();

    expect(host.querySelector('[role="status"]')?.textContent?.trim()).toBe('1 resultado');
  });
});
