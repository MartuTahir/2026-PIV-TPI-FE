import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { vi } from 'vitest';

import { GenericPagination, GenericSearchField } from '@2026-p4-fe/ui';

import { COURSES_FIXTURE } from '../../data-access/accounting.fixtures';
import type { BackendEquipSelectionItem } from '../../data-access/accounting-http/backend-accounting.dto';
import type { AccountingItem, CourseAccounting } from '../../data-access/accounting.models';
import { unitIds, type BagRow } from '../../data-access/equip-layout';
import { EconomyInventoryComponent } from './economy-inventory.component';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

describe('EconomyInventoryComponent', () => {
  let fixture: ComponentFixture<EconomyInventoryComponent>;
  let host: HTMLElement;
  let selection: ReturnType<typeof vi.fn<(items: BackendEquipSelectionItem[]) => void>>;
  const [course] = COURSES_FIXTURE;

  const show = (value: CourseAccounting): void => {
    fixture.componentRef.setInput('course', value);
    fixture.detectChanges();
  };
  /** The popup of the picked item; the overlay draws it outside the component. */
  const popup = (): HTMLElement | null => document.querySelector<HTMLElement>('.popup');
  const popupText = (): string => (popup()?.textContent ?? '').replace(/\s+/g, ' ');
  /** What the screen shows, the popup included. */
  const text = (): string => `${(host.textContent ?? '').replace(/\s+/g, ' ')} ${popupText()}`;
  const titles = (selector: string): string[] =>
    Array.from(host.querySelectorAll(`${selector} generic-item-tile button`)).map(
      tile => tile.getAttribute('title') ?? '',
    );
  const rows = (): Element[] => Array.from(host.querySelectorAll('.compartment'));
  const poolTile = (name: string): HTMLButtonElement | null =>
    host.querySelector<HTMLButtonElement>(`.catalog generic-item-tile button[title^="${name}"]`);
  const press = (label: string): void => {
    Array.from(document.querySelectorAll<HTMLButtonElement>('.popup generic-button button'))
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
  const trigger = (): HTMLButtonElement | null =>
    host.querySelector<HTMLButtonElement>('.toolbar .tpi-popover-trigger');
  /** Opens the filters menu, if closed, and returns the checkboxes of its nth group. */
  const openMenu = (group: number): string[] => {
    if (trigger()?.getAttribute('aria-expanded') !== 'true') click(trigger());
    const groups = document.querySelectorAll('.filter-panel .filter-options');
    return Array.from(groups[group]?.querySelectorAll('generic-checkbox') ?? []).map(box =>
      (box.textContent ?? '').replace(/\s+/g, ' ').trim(),
    );
  };
  /** Ticks or unticks the checkbox of the open filter menu that starts with `label`. */
  const check = (label: string): void => {
    const box = Array.from(document.querySelectorAll('.filter-options generic-checkbox')).find(
      element => (element.textContent ?? '').trim().startsWith(label),
    );
    click(box?.querySelector<HTMLInputElement>('input'));
  };
  const freeSlots = (row: number): HTMLButtonElement[] =>
    Array.from(rows()[row].querySelectorAll<HTMLButtonElement>('generic-item-slot button'));
  const doubleClick = (element: HTMLElement | null): void => {
    element?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    fixture.detectChanges();
  };
  const item = (id: string, extra: Partial<AccountingItem> = {}): AccountingItem => ({
    id,
    name: id,
    art: { kind: 'chest', tier: 1 },
    scope: 'ALL',
    quantity: 1,
    ...extra,
  });
  /** An item as Accounting reports it EQUIPPED: every unit in `row`. */
  const equippedIn = (equipped: AccountingItem, row: BagRow): AccountingItem => ({
    ...equipped,
    instanceRows: Object.fromEntries(unitIds(equipped).map(id => [id, row])),
  });

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      providers: [provideSpanishI18n()],
      imports: [EconomyInventoryComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(EconomyInventoryComponent);
    host = fixture.nativeElement as HTMLElement;
    selection = vi.fn<(items: BackendEquipSelectionItem[]) => void>();
    fixture.componentInstance.selectionChange.subscribe(selection);
    show(course);
  });

  it('explains how to equip by the backpack and the border colours by the list title', () => {
    const help = (selector: string): string | null =>
      host
        .querySelector(`${selector} app-help-hint button[aria-haspopup]`)
        ?.getAttribute('aria-label') ?? null;

    expect(help('.suitcase .pack-head')).toBe('Ayuda: Cómo equipar');
    expect(
      host.querySelector('.title-hint button[aria-haspopup]')?.getAttribute('aria-label'),
    ).toBe('Ayuda: Ítems disponibles');
  });

  it('has the mascot peek up in the item popup, happy with the pick and startled by an error', () => {
    const mood = (): string | null =>
      popup()?.querySelector('.peek > app-mascot [data-mood]')?.getAttribute('data-mood') ?? null;
    expect(host.querySelector('app-mascot')).toBeNull();

    click(poolTile('Libro de Signals'));
    expect(mood()).toBe('happy');

    fixture.componentRef.setInput('saveError', 'accounting.inventory.saveFailed');
    fixture.detectChanges();
    expect(mood()).toBe('oops');
  });

  it('shows the backpack in 3D with no robot and no visible title, named after the course', () => {
    expect(host.querySelector('.suitcase app-mascot')).toBeNull();
    expect(host.querySelector('.suitcase h2')).toBeNull();
    expect(host.querySelector('.suitcase app-item-viewer-3d')).not.toBeNull();
    expect(host.querySelector('.suitcase')?.getAttribute('aria-label')).toBe(
      'Maleta de Angular Avanzado',
    );
  });

  it('counts the slots in use, without the total the meter already shows', () => {
    expect(host.querySelector('.suitcase .meta')?.textContent?.trim()).toBe('3 ranuras ocupadas');
  });

  it('says "1 ranura ocupada" in singular with a single equipped unit', () => {
    show({
      ...course,
      reservedItems: [],
      equippedItems: [
        equippedIn(
          item('shield', { name: 'Escudo', quantity: 1, instanceIds: ['only'] }),
          'PRACTICAL',
        ),
      ],
    });

    expect(host.querySelector('.suitcase .meta')?.textContent?.trim()).toBe('1 ranura ocupada');
  });

  it('says each row takes the items of its kind and the ones for any challenge', () => {
    expect(rows()[0].textContent).toContain('Ítems de Prácticos o generales');
    expect(rows()[1].textContent).toContain('Ítems de Teóricos o generales');
    expect(rows()[2].textContent).toContain('Solo ítems de Accesorios');
    expect(rows()[2].textContent).not.toContain('generales');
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
    const [items] = selection.mock.calls[0];
    expect(items.length).toBe(4);
    expect(items.filter(item => item.itemInstanceId.startsWith('ang-11#'))).toEqual([
      { itemInstanceId: 'ang-11#0', row: 'PRACTICAL' },
    ]);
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

  it('equips the double-clicked item in the slot the student chose, then the next free one', () => {
    show({
      ...course,
      equippedItems: [],
      unlockedItems: [
        item('General', { quantity: 2 }),
        item('Signals', { scope: 'THEORETICAL_ONLY' }),
      ],
    });
    click(freeSlots(1)[1]);

    expect(host.querySelector('.compartment:nth-child(2) .drop.chosen')).not.toBeNull();
    expect(freeSlots(1)[1].getAttribute('aria-label')).toBe('Ranura elegida de Teóricos');
    expect(text()).toContain('Ranura de Teóricos elegida');

    doubleClick(poolTile('General'));

    expect(titles('.compartment:nth-child(2)')).toEqual(['General']);
    expect(freeSlots(1).map(slot => slot.classList.contains('tpi-ready'))).toEqual([false, true]);

    doubleClick(poolTile('Signals'));

    expect(titles('.compartment:nth-child(2)').map(title => title.split(':')[0])).toEqual([
      'General',
      'Signals',
    ]);
    expect(titles('.compartment:nth-child(1)')).toEqual([]);
    expect(selection).toHaveBeenCalledTimes(2);
  });

  it('glows every item in its type colour and fades the ones a chosen slot cannot take', () => {
    show({
      ...course,
      equippedItems: [],
      unlockedItems: [item('Práctico', { scope: 'PRACTICAL_ONLY' }), item('General')],
    });
    const tile = (name: string): HTMLElement | null | undefined =>
      poolTile(name)?.closest<HTMLElement>('.drag');

    expect(tile('Práctico')?.dataset['glow']).toBe('practice');
    expect(tile('General')?.dataset['glow']).toBe('general');
    expect(host.querySelectorAll('.pool .drag.glow').length).toBe(2);

    click(freeSlots(1)[0]);

    expect(tile('Práctico')?.classList).toContain('off-target');
    expect(tile('Práctico')?.classList).not.toContain('glow');
    expect(tile('General')?.classList).toContain('glow');
  });

  it('leaves an item that does not fit the chosen row in the list and says why', () => {
    show({
      ...course,
      equippedItems: [],
      unlockedItems: [item('Práctico', { scope: 'PRACTICAL_ONLY' })],
    });
    click(freeSlots(1)[0]);

    doubleClick(poolTile('Práctico'));

    expect(titles('.catalog')).toEqual(['Práctico']);
    expect(host.querySelector('.target')?.textContent).toContain(
      'Práctico no entra en la fila de Teóricos que elegiste.',
    );
    expect(selection).not.toHaveBeenCalled();

    click(poolTile('Práctico'));
    expect(popupText()).toContain('no entra en la fila de Teóricos');
  });

  it('releases the chosen slot when pressed again, and double click then uses the first free slot', () => {
    show({ ...course, equippedItems: [], unlockedItems: [item('General')] });
    click(freeSlots(2)[2]);
    click(freeSlots(2)[2]);

    expect(host.querySelector('.drop.chosen')).toBeNull();

    doubleClick(poolTile('General'));

    expect(titles('.compartment:nth-child(1)')).toEqual(['General']);
  });

  it('takes an equipped item back to the list with a double click, but not while saving', () => {
    const reloj = (): HTMLElement | null =>
      host.querySelector<HTMLElement>('.compartment:nth-child(2) generic-item-tile button');

    fixture.componentRef.setInput('saving', true);
    fixture.detectChanges();
    doubleClick(reloj());
    expect(selection).not.toHaveBeenCalled();

    fixture.componentRef.setInput('saving', false);
    fixture.detectChanges();
    doubleClick(reloj());

    expect(titles('.compartment:nth-child(2)')).toEqual([]);
    expect(poolTile('Reloj de prórroga')).not.toBeNull();
    expect(selection).toHaveBeenCalledTimes(1);
  });

  it('marks no shield as a spare, even with two of the same effect', () => {
    show({
      ...course,
      unlockedItems: [],
      equippedItems: [
        equippedIn(
          item('shields', {
            name: 'Escudo',
            effect: 'ABSORB_FAILURE',
            quantity: 2,
            remainingUses: 1,
            instanceIds: ['new', 'old'],
            instanceCreated: { new: '2026-10-20T10:00:00Z', old: '2026-10-19T10:00:00Z' },
          }),
          'PRACTICAL',
        ),
      ],
    });
    const filled = Array.from(host.querySelectorAll<HTMLElement>('.tpi-slot.tpi-filled'));

    expect(filled.length).toBe(2);
    expect(filled.some(slot => slot.classList.contains('spare'))).toBe(false);
    expect(filled.every(slot => !slot.getAttribute('aria-label')?.includes('de repuesto'))).toBe(
      true,
    );

    click(filled[0].querySelector<HTMLButtonElement>('generic-item-tile button'));

    expect(popupText()).not.toContain('De repuesto');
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
    expect(selection.mock.calls[1][0]).toEqual([{ itemInstanceId: 'ang-5#0', row: 'PRACTICAL' }]);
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

    expect(popupText()).toContain('3 de 3 usos');
  });

  it('describes the picked item by its type when Accounting sends no description', () => {
    show({ ...course, unlockedItems: [item('Escudo', { kind: 'SHIELD' })] });

    click(poolTile('Escudo'));

    expect(popupText()).toContain('Absorbe fallos en desafíos.');
  });

  it('says so when no free slot fits the picked item', () => {
    const units = (id: string, n: number): AccountingItem => ({
      id,
      name: `Práctico ${id}`,
      art: { kind: 'chest', tier: 1 },
      scope: 'PRACTICAL_ONLY',
      quantity: n,
    });
    show({
      ...course,
      equippedItems: [equippedIn(units('full', 3), 'PRACTICAL')],
      unlockedItems: [units('more', 1)],
    });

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

  it('opens the picked item and its action in a popup, and closes it on a second tap', () => {
    expect(popup()).toBeNull();

    click(poolTile('Libro de Signals'));

    expect(popup()?.getAttribute('role')).toBe('dialog');
    expect(popupText()).toContain('Ítem seleccionado');
    expect(popupText()).toContain('Libro de Signals');
    expect(popupText()).toContain('Teóricos');
    expect(popupText()).toContain('Equipar');

    click(poolTile('Libro de Signals'));

    expect(popup()).toBeNull();
  });

  it('closes the popup with its close button and with Escape', () => {
    click(poolTile('Libro de Signals'));
    click(popup()?.querySelector<HTMLButtonElement>('.popup-close button'));
    expect(popup()).toBeNull();

    click(poolTile('Libro de Signals'));
    popup()?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(popup()).toBeNull();
  });

  it('follows the last unit into its slot once equipped, still picked, offering "Quitar"', () => {
    click(poolTile('Libro de Signals'));
    press('Equipar');
    fixture.detectChanges();

    expect(selection).toHaveBeenCalledTimes(1);
    expect(popupText()).toContain('En la mochila');
    expect(popupText()).toContain('Quitar');

    press('Quitar');
    fixture.detectChanges();

    expect(popup()).toBeNull();
    expect(selection).toHaveBeenCalledTimes(2);
  });

  it('closes the popup when its tile leaves the page: another page, filter or order', () => {
    const many = Array.from({ length: 25 }, (_, i) =>
      item(`General ${String(i).padStart(2, '0')}`),
    );
    show({ ...course, unlockedItems: many, equippedItems: [] });
    click(poolTile('General 00'));
    expect(popup()).not.toBeNull();

    emit(GenericPagination, 'pageChange', 1);
    expect(popup()).toBeNull();

    click(poolTile('General 20'));
    emit(GenericSearchField, 'valueChange', 'General 2');
    expect(popup()).toBeNull();
  });

  it('lets the picked item go when a smaller page leaves its tile out, as a resized window does', () => {
    const many = Array.from({ length: 25 }, (_, i) =>
      item(`General ${String(i).padStart(2, '0')}`),
    );
    show({ ...course, unlockedItems: many, equippedItems: [] });
    click(poolTile('General 05'));
    expect(popup()).not.toBeNull();

    // What fitPageToList does when the window shrinks; jsdom has no layout to resize.
    const screen = fixture.componentInstance as unknown as {
      pageSize: { set(size: number): void };
      picked: () => unknown;
    };
    screen.pageSize.set(4);
    fixture.detectChanges();
    fixture.detectChanges();

    expect(popup()).toBeNull();
    expect(screen.picked()).toBeNull();
  });

  it('marks the popup as a non-modal dialog, since the tiles behind it still respond', () => {
    click(poolTile('Libro de Signals'));

    expect(popup()?.getAttribute('role')).toBe('dialog');
    expect(popup()?.hasAttribute('aria-modal')).toBe(false);
  });

  it('moves focus into the popup and back to the tile when its close button is pressed', async () => {
    click(poolTile('Libro de Signals'));
    await fixture.whenStable();

    expect(popup()?.contains(document.activeElement)).toBe(true);

    click(popup()?.querySelector<HTMLButtonElement>('.popup-close button'));

    expect(document.activeElement).toBe(poolTile('Libro de Signals'));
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

  it('clears every filter from the end of the menu, the search beside it included', () => {
    emit(GenericSearchField, 'valueChange', 'Caja');
    openMenu(0);
    check('Prácticos');
    expect(poolNames()).toEqual(['Caja de herramientas']);

    click(
      Array.from(
        document.querySelectorAll<HTMLButtonElement>('.filter-panel generic-button button'),
      ).find(button => button.textContent?.includes('Limpiar filtros')),
    );

    expect(poolNames().length).toBe(5);
    expect(trigger()?.textContent).toContain('Sin filtros');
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

  it('filters by scope from a menu of checkboxes that count the free units, without Accesorios', () => {
    expect(trigger()?.textContent).toContain('Sin filtros · Nombre');
    const scopes = openMenu(0);
    expect(scopes.slice(0, 4)).toEqual([
      'Todos los alcances',
      'Todos los desafíos (2)',
      'Prácticos (3)',
      'Teóricos (1)',
    ]);
    expect(scopes[4]).toContain('Solo los que entran en la mochila ahora');
    expect(poolNames()).toContain('Cofre sorpresa');

    check('Prácticos');
    check('Teóricos');

    expect(poolNames()).toEqual(['Caja de herramientas', 'Checklist', 'Libro de Signals']);
    expect(trigger()?.textContent).toContain('2 filtros · Nombre');

    check('Todos los alcances');

    expect(poolNames().length).toBe(5);
  });

  it('adds another scope to "Todos los desafíos" instead of locking the rest out', () => {
    show({
      ...course,
      equippedItems: [item('full', { scope: 'THEORETICAL_ONLY', quantity: 3 })],
      unlockedItems: [item('General'), item('Práctico', { scope: 'PRACTICAL_ONLY' })],
    });
    openMenu(0);

    check('Todos los desafíos');
    expect(poolNames()).toEqual(['General']);
    expect(trigger()?.textContent).toContain('1 filtros');

    check('Prácticos');
    expect(poolNames()).toEqual(['General', 'Práctico']);

    const theory = Array.from(
      document.querySelectorAll<HTMLInputElement>('.filter-options generic-checkbox input'),
    )[3];
    expect(theory.disabled).toBe(false);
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

    expect(openMenu(1)).toEqual(['Todos los tipos', 'Escudos (1)', 'Vidas (2)', 'Otros (1)']);

    check('Escudos');
    check('Otros');

    expect(poolNames()).toEqual(['Escudo', 'Raro']);
  });

  it('can keep only the items that fit a free slot of the backpack now', () => {
    show({
      ...course,
      equippedItems: [
        equippedIn(item('full', { scope: 'PRACTICAL_ONLY', quantity: 3 }), 'PRACTICAL'),
      ],
      unlockedItems: [
        item('Práctico', { scope: 'PRACTICAL_ONLY' }),
        item('Teórico', { scope: 'THEORETICAL_ONLY' }),
      ],
    });

    openMenu(0);
    check('Solo los que entran');

    expect(poolNames()).toEqual(['Teórico']);
  });

  it('orders the list as the student picks', () => {
    openMenu(0);
    click(
      Array.from(document.querySelectorAll<HTMLInputElement>('.filter-sort input')).find(
        radio => radio.value === 'units',
      ),
    );

    expect(trigger()?.textContent).toContain('Sin filtros · Más unidades');
    expect(poolNames().slice(0, 2)).toEqual(['Caja de herramientas', 'Estrella de bonus']);
  });

  it('only offers a checkbox for the unknown scope when some item has it', () => {
    expect(openMenu(0).join()).not.toContain('Otro alcance');
    click(trigger());

    show({
      ...course,
      unlockedItems: [
        { id: 'x', name: 'Misterio', art: { kind: 'chest', tier: 1 }, scope: 'OTHER', quantity: 1 },
      ],
    });

    expect(openMenu(0).join()).toContain('Otro alcance (1)');
    click(poolTile('Misterio'));
    expect(text()).toContain('todavía no tiene una fila');
  });

  it('blocks the actions while the page saves and explains a failed save', () => {
    fixture.componentRef.setInput('saving', true);
    click(poolTile('Caja de herramientas'));

    const equip = Array.from(
      document.querySelectorAll<HTMLButtonElement>('.popup generic-button button'),
    ).find(button => button.textContent?.includes('Equipar'));
    expect(equip?.disabled).toBe(true);
    expect(text()).not.toContain('Guardando tu equipamiento');

    fixture.componentRef.setInput('saving', false);
    fixture.componentRef.setInput('saveError', 'accounting.inventory.saveFailed');
    fixture.detectChanges();

    expect(host.querySelector('[role="alert"]')?.textContent).toContain(
      'No pudimos guardar tu equipamiento',
    );
  });

  it('never offers the third row to a general item', () => {
    click(
      host.querySelector<HTMLButtonElement>('.compartment:nth-child(1) generic-item-tile button'),
    );
    press('Quitar');
    click(poolTile('Pergamino de pistas'));

    expect(rows()[2].querySelector('generic-item-slot button.tpi-ready')).toBeNull();
    expect(rows()[1].querySelector('generic-item-slot button.tpi-ready')).not.toBeNull();
  });

  it('sends the new row of a general item moved to Teóricos and draws it where Accounting says', () => {
    click(
      host.querySelector<HTMLButtonElement>('.compartment:nth-child(1) generic-item-tile button'),
    );
    press('Quitar');
    click(poolTile('Pergamino de pistas'));
    click(rows()[1].querySelector<HTMLButtonElement>('generic-item-slot button.tpi-ready'));

    const [sent] = selection.mock.calls[selection.mock.calls.length - 1];
    const moved = sent.find(unit => unit.itemInstanceId.startsWith('ang-1#'));
    expect(moved?.row).toBe('THEORETICAL');

    // The row lives in Accounting: the next read draws what it answered, nothing kept here.
    show({
      ...course,
      equippedItems: course.equippedItems.map(equipped =>
        equipped.id === 'ang-1' ? equippedIn(equipped, 'THEORETICAL') : equipped,
      ),
    });

    expect(titles('.compartment:nth-child(2)')).toContain('Pergamino de pistas');
    expect(titles('.compartment:nth-child(1)')).not.toContain('Pergamino de pistas');
  });
});
