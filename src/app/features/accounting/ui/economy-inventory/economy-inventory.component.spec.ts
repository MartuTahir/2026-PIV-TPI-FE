import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { vi } from 'vitest';

import { GenericSearchField } from '@2026-p4-fe/ui';

import { COURSES_FIXTURE } from '../../data-access/accounting.fixtures';
import type { AccountingItem, CourseAccounting } from '../../data-access/accounting.models';
import { EconomyInventoryComponent } from './economy-inventory.component';
import { AuthService } from '../../../../core/auth/auth.service';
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

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      providers: [
        provideSpanishI18n(),
        { provide: AuthService, useValue: { currentUser: signal({ role: 'student' }) } },
      ],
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

  it('shows the items a challenge in progress reserved, apart from the backpack', () => {
    expect(titles('.reserved')).toEqual(['Escudo · 1/2 usos']);
  });

  it('equips one unit of the picked item and leaves the rest in its group', () => {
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

  it('pages each group of available items with arrows', () => {
    const many = Array.from({ length: 12 }, (_, i): AccountingItem => ({
      id: `g${i}`,
      name: `General ${String(i).padStart(2, '0')}`,
      art: { kind: 'chest', tier: 1 },
      scope: 'ALL',
      quantity: 1,
    }));
    show({ ...course, unlockedItems: many, equippedItems: [] });
    const general = (): Element => host.querySelectorAll('.group')[0];

    expect(general().querySelectorAll('generic-item-tile').length).toBe(10);
    expect(general().querySelector('.page')?.textContent?.trim()).toBe('1 / 2');

    const [, next] = Array.from(general().querySelectorAll<HTMLButtonElement>('.pager button'));
    click(next);

    expect(general().querySelectorAll('generic-item-tile').length).toBe(2);
    expect(general().querySelector('.page')?.textContent?.trim()).toBe('2 / 2');
  });

  it('narrows each group with its own search', () => {
    fixture.debugElement
      .queryAll(By.directive(GenericSearchField))[1]
      .triggerEventHandler('valueChange', 'zzz');
    fixture.detectChanges();

    expect(text()).toContain('Ningún ítem coincide con "zzz".');
    expect(poolTile('Estrella de bonus')).not.toBeNull();
  });

  it('only adds a group for items of an unknown scope when there are some', () => {
    const badges = (): string[] =>
      Array.from(host.querySelectorAll('.group generic-badge')).map(
        b => b.textContent?.trim() ?? '',
      );
    expect(badges()).not.toContain('Otro alcance');

    show({
      ...course,
      unlockedItems: [
        { id: 'x', name: 'Misterio', art: { kind: 'chest', tier: 1 }, scope: 'OTHER', quantity: 1 },
      ],
    });

    expect(badges()).toContain('Otro alcance');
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
