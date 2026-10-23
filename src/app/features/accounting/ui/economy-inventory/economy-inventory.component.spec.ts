import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { vi } from 'vitest';

import {
  GenericDropdown,
  GenericFilterChips,
  GenericPagination,
  GenericSearchField,
  GenericSwitch,
} from '@2026-p4-fe/ui';

import { COURSES_FIXTURE } from '../../data-access/accounting.fixtures';
import type { AccountingItem, CourseAccounting } from '../../data-access/accounting.models';
import { EconomyInventoryComponent } from './economy-inventory.component';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

describe('EconomyInventoryComponent', () => {
  let fixture: ComponentFixture<EconomyInventoryComponent>;
  let host: HTMLElement;
  let selection: ReturnType<typeof vi.fn<(ids: string[]) => void>>;
  const [course] = COURSES_FIXTURE;

  const show = (value: CourseAccounting): void => {
    fixture.componentRef.setInput('course', value);
    fixture.detectChanges();
  };
  const text = (): string => (host.textContent ?? '').replace(/\s+/g, ' ');
  const titles = (selector: string): string[] =>
    Array.from(host.querySelectorAll(`${selector} generic-item-tile button`)).map(
      tile => tile.getAttribute('title') ?? '',
    );
  const rows = (): Element[] => Array.from(host.querySelectorAll('.compartment'));
  const poolTile = (name: string): HTMLButtonElement | null =>
    host.querySelector<HTMLButtonElement>(`.catalog generic-item-tile button[title^="${name}"]`);
  const press = (label: string): void => {
    Array.from(host.querySelectorAll<HTMLButtonElement>('.info generic-button button'))
      .find(button => button.textContent?.includes(label))
      ?.click();
    fixture.detectChanges();
  };
  const click = (element: HTMLElement | null | undefined): void => {
    element?.click();
    fixture.detectChanges();
  };
  /** Fires an output of the nth kit component of a type, as a user of it would. */
  const emit = (type: unknown, output: string, value: unknown, index = 0): void => {
    fixture.debugElement
      .queryAll(By.directive(type as never))
      [index].triggerEventHandler(output, value);
    fixture.detectChanges();
  };
  const poolNames = (): string[] =>
    Array.from(host.querySelectorAll('.pool generic-item-tile button')).map(
      tile => (tile.getAttribute('title') ?? '').split(':')[0].split(' · ')[0],
    );
  const chips = (index: number): string[] =>
    Array.from(host.querySelectorAll('generic-filter-chips')[index].querySelectorAll('button')).map(
      chip => (chip.textContent ?? '').replace(/\s+/g, ' ').trim(),
    );
  const item = (id: string, extra: Partial<AccountingItem> = {}): AccountingItem => ({
    id,
    name: id,
    art: { kind: 'chest', tier: 1 },
    scope: 'ALL',
    quantity: 1,
    ...extra,
  });

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      providers: [provideSpanishI18n()],
      imports: [EconomyInventoryComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(EconomyInventoryComponent);
    host = fixture.nativeElement as HTMLElement;
    selection = vi.fn<(ids: string[]) => void>();
    fixture.componentInstance.selectionChange.subscribe(selection);
    show(course);
  });

  it('explains the item statuses from a help button beside the backpack title', () => {
    const trigger = host.querySelector<HTMLButtonElement>('app-help-hint button[aria-haspopup]');

    expect(trigger?.getAttribute('aria-label')).toBe('Ayuda: Ítems');
    expect(host.querySelector('.title-row h2.title')).not.toBeNull();
    expect(host.querySelector('h2 app-help-hint')).toBeNull();
  });

  it('has the mascot peek out of the backpack, happy with a picked item and startled by an error', () => {
    const mood = (): string | null =>
      host.querySelector('.pack-stage app-mascot [data-mood]')?.getAttribute('data-mood') ?? null;
    // In the peek, cut at the rim of the open backpack drawing next to it.
    expect(host.querySelector('.pack-stage > .peek > app-mascot')).not.toBeNull();
    expect(host.querySelector('.pack-stage > .peek + app-accounting-backpack')).not.toBeNull();
    expect(mood()).toBe('idle');

    click(poolTile('Libro de Signals'));
    expect(mood()).toBe('happy');

    fixture.componentRef.setInput('saveError', 'accounting.inventory.saveFailed');
    fixture.detectChanges();
    expect(mood()).toBe('oops');
  });

  it('names the backpack after the course and counts the slots in use', () => {
    expect(text()).toContain('Maleta de Angular Avanzado');
    expect(text()).toContain('3 de 9 ranuras ocupadas');
  });

  it('has three rows of three slots: Prácticos, Teóricos and Accesorios', () => {
    expect(rows().map(row => row.querySelector('generic-badge')?.textContent?.trim())).toEqual([
      'Prácticos',
      'Teóricos',
      'Accesorios',
    ]);
    expect(rows().map(row => row.querySelectorAll('.drop').length)).toEqual([3, 3, 3]);
  });

  it('puts each equipped unit in a slot of a row it fits', () => {
    expect(titles('.compartment:nth-child(1)')).toEqual([
      'Pergamino de pistas',
      'Medalla de oratoria',
    ]);
    expect(titles('.compartment:nth-child(2)')).toEqual(['Reloj de prórroga']);
    expect(titles('.compartment:nth-child(3)')).toEqual([]);
  });

  it('leaves out the items a challenge in progress reserved', () => {
    expect(text()).not.toContain('En uso en un desafío');
    expect(titles('').some(title => title.startsWith('Escudo'))).toBe(false);
  });

  it('equips one unit of the picked item and leaves the rest in the list', () => {
    click(poolTile('Caja de herramientas'));
    expect(text()).toContain('2 libres');

    press('Equipar');

    expect(titles('.compartment:nth-child(1)')).toContain('Caja de herramientas');
    expect(poolTile('Caja de herramientas')?.textContent).not.toContain('×');
    expect(selection).toHaveBeenCalledTimes(1);
    const [ids] = selection.mock.calls[0];
    expect(ids.length).toBe(4);
    expect(ids.filter(id => id.startsWith('ang-11#')).length).toBe(1);
  });

  it('places the picked item in the free slot the student presses', () => {
    click(poolTile('Libro de Signals'));
    const theory = rows()[1];
    const practice = rows()[0];

    expect(
      practice.querySelector<HTMLButtonElement>('generic-item-slot button.tpi-off'),
    ).not.toBeNull();
    click(theory.querySelector<HTMLButtonElement>('generic-item-slot button.tpi-ready'));

    expect(
      titles('.compartment:nth-child(2)').some(title => title.startsWith('Libro de Signals')),
    ).toBe(true);
    expect(selection).toHaveBeenCalledTimes(1);
  });

  it('removes an item from its slot with "Quitar", without a remove button on the slot', () => {
    expect(host.querySelector('.tpi-slot-x')).toBeNull();

    click(
      host.querySelector<HTMLButtonElement>('.compartment:nth-child(2) generic-item-tile button'),
    );
    expect(text()).toContain('En la mochila');

    press('Quitar');

    expect(titles('.compartment:nth-child(2)')).toEqual([]);
    expect(poolTile('Reloj de prórroga')).not.toBeNull();

    click(
      host.querySelector<HTMLButtonElement>('.compartment:nth-child(1) generic-item-tile button'),
    );
    press('Quitar');

    expect(titles('.compartment:nth-child(1)')).toEqual(['Medalla de oratoria']);
    expect(selection).toHaveBeenCalledTimes(2);
    expect(selection.mock.calls[1][0]).toEqual(['ang-5#0']);
  });

  it('tells the uses left of a multi-use item in its detail, not on its tile', () => {
    show({
      ...course,
      unlockedItems: [
        {
          id: 'sh',
          name: 'Escudo triple',
          art: { kind: 'shield', tier: 3 },
          scope: 'ALL',
          quantity: 1,
          remainingUses: 3,
          maxCharges: 3,
        },
      ],
    });
    expect(text()).not.toContain('3/3');

    click(poolTile('Escudo triple'));

    expect(host.querySelector('.info')?.textContent).toContain('3 de 3 usos');
  });

  it('describes the picked item by its type when Accounting sends no description', () => {
    show({ ...course, unlockedItems: [item('Escudo', { kind: 'SHIELD' })] });

    click(poolTile('Escudo'));

    expect(host.querySelector('.detail')?.textContent).toContain('Absorbe fallos en desafíos.');
  });

  it('says so when no free slot fits the picked item', () => {
    const units = (id: string, n: number): AccountingItem => ({
      id,
      name: `Práctico ${id}`,
      art: { kind: 'chest', tier: 1 },
      scope: 'PRACTICAL_ONLY',
      quantity: n,
    });
    show({ ...course, equippedItems: [units('full', 3)], unlockedItems: [units('more', 1)] });

    click(poolTile('Práctico more'));

    expect(text()).toContain('No queda una ranura libre');
  });

  it('lists every available item in one section, by name, instead of a group per scope', () => {
    expect(host.querySelectorAll('.catalog .pool').length).toBe(1);
    expect(poolNames()).toEqual([
      'Caja de herramientas',
      'Checklist',
      'Cofre sorpresa',
      'Estrella de bonus',
      'Libro de Signals',
    ]);
    expect(text()).toContain('5 de 5 ítems disponibles');
  });

  it('shows the picked item and its action in a card on the right, and a hint before', () => {
    const card = (): string => host.querySelector('.detail')?.textContent ?? '';
    expect(card()).toContain('Ítem seleccionado');
    expect(card()).toContain('Tocá un ítem');

    click(poolTile('Libro de Signals'));

    expect(card()).toContain('Libro de Signals');
    expect(card()).toContain('Teóricos');
    expect(host.querySelector('.detail generic-button')?.textContent).toContain('Equipar');

    click(poolTile('Libro de Signals'));

    expect(card()).toContain('Tocá un ítem');
  });

  it('pages the available items with the kit pager and focuses the list', () => {
    const many = Array.from({ length: 25 }, (_, i) =>
      item(`General ${String(i).padStart(2, '0')}`),
    );
    show({ ...course, unlockedItems: many, equippedItems: [] });

    expect(poolNames().length).toBe(20);

    emit(GenericPagination, 'pageChange', 1);

    expect(poolNames()).toEqual([
      'General 20',
      'General 21',
      'General 22',
      'General 23',
      'General 24',
    ]);
    expect(document.activeElement).toBe(host.querySelector('.pool'));
  });

  it('narrows the list by name and offers to clear the filters when nothing matches', () => {
    emit(GenericSearchField, 'valueChange', 'zzz');

    expect(text()).toContain('Ningún ítem coincide con tus filtros');
    expect(text()).toContain('0 de 5 ítems disponibles');

    Array.from(host.querySelectorAll<HTMLButtonElement>('.empty generic-button button'))
      .find(button => button.textContent?.includes('Limpiar filtros'))
      ?.click();
    fixture.detectChanges();

    expect(poolNames().length).toBe(5);
  });

  it('filters by scope with chips that count the free units of each one, without Accesorios', () => {
    expect(chips(0)).toEqual(['Todos los desafíos (2)', 'Prácticos (3)', 'Teóricos (1)']);
    expect(poolNames()).toContain('Cofre sorpresa');

    emit(GenericFilterChips, 'valueChange', ['PRACTICAL_ONLY', 'THEORETICAL_ONLY']);

    expect(poolNames()).toEqual(['Caja de herramientas', 'Checklist', 'Libro de Signals']);
  });

  it('filters by item type, naming only the types the student has', () => {
    show({
      ...course,
      equippedItems: [],
      unlockedItems: [
        item('Escudo', { kind: 'SHIELD' }),
        item('Vida', { kind: 'LIFE', quantity: 2 }),
        item('Raro', { kind: 'SOMETHING_NEW' }),
      ],
    });

    expect(chips(1)).toEqual(['Escudos (1)', 'Vidas (2)', 'Otros (1)']);

    emit(GenericFilterChips, 'valueChange', ['SHIELD', 'OTHER'], 1);

    expect(poolNames()).toEqual(['Escudo', 'Raro']);
  });

  it('can keep only the items that fit a free slot of the backpack now', () => {
    show({
      ...course,
      equippedItems: [item('full', { scope: 'PRACTICAL_ONLY', quantity: 3 })],
      unlockedItems: [
        item('Práctico', { scope: 'PRACTICAL_ONLY' }),
        item('Teórico', { scope: 'THEORETICAL_ONLY' }),
      ],
    });

    emit(GenericSwitch, 'checkedChange', true);

    expect(poolNames()).toEqual(['Teórico']);
  });

  it('orders the list as the student picks', () => {
    emit(GenericDropdown, 'itemSelect', { id: 'units', label: 'Más unidades' });

    expect(host.querySelector('generic-dropdown')?.textContent).toContain('Ordenar: Más unidades');
    expect(poolNames().slice(0, 2)).toEqual(['Caja de herramientas', 'Estrella de bonus']);
  });

  it('only offers a chip for the unknown scope when some item has it', () => {
    expect(chips(0).join()).not.toContain('Otro alcance');

    show({
      ...course,
      unlockedItems: [
        { id: 'x', name: 'Misterio', art: { kind: 'chest', tier: 1 }, scope: 'OTHER', quantity: 1 },
      ],
    });

    expect(chips(0).join()).toContain('Otro alcance (1)');
    click(poolTile('Misterio'));
    expect(text()).toContain('todavía no tiene una fila');
  });

  it('blocks the actions while the page saves and explains a failed save', () => {
    fixture.componentRef.setInput('saving', true);
    click(poolTile('Caja de herramientas'));

    const equip = Array.from(
      host.querySelectorAll<HTMLButtonElement>('.info generic-button button'),
    )[0];
    expect(equip.disabled).toBe(true);
    expect(text()).toContain('Guardando tu equipamiento');

    fixture.componentRef.setInput('saving', false);
    fixture.componentRef.setInput('saveError', 'accounting.inventory.saveFailed');
    fixture.detectChanges();

    expect(host.querySelector('[role="alert"]')?.textContent).toContain(
      'No pudimos guardar tu equipamiento',
    );
  });

  it('keeps a general item in the row the student moved it to after a reload', () => {
    click(
      host.querySelector<HTMLButtonElement>('.compartment:nth-child(1) generic-item-tile button'),
    );
    press('Quitar');
    click(poolTile('Pergamino de pistas'));
    click(rows()[2].querySelector<HTMLButtonElement>('generic-item-slot button.tpi-ready'));

    show({ ...course, equippedItems: [...course.equippedItems] });

    expect(titles('.compartment:nth-child(3)')).toEqual(['Pergamino de pistas']);
  });
});
