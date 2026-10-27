import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { DebugElement } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { beforeEach, describe, expect, it } from 'vitest';

import { GenericSegmented } from '@2026-p4-fe/ui';

import { InventoryDockComponent, type ChosenStack, type RowMove } from './inventory-dock.component';
import type { AccountingItem } from '../../../accounting/data-access/accounting.models';
import { inventorySeed } from '../../data-access/mocks/inventory.seed';
import { COURSE_SEED_ID, DEMO_STUDENT_ID } from '../../data-access/mocks/seed';
import { equippableStacks } from '../../data-access/inventory/inventory-equipment';

describe('InventoryDockComponent', () => {
  const seed = inventorySeed(COURSE_SEED_ID, DEMO_STUDENT_ID);
  const stacks = equippableStacks(seed.items);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [InventoryDockComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
  });

  function render(
    over: Partial<{
      chosen: ChosenStack[];
      total: number;
      full: boolean;
      locked: boolean;
      dirty: boolean;
      saving: boolean;
      maxLives: number | null;
    }> = {},
  ): ComponentFixture<InventoryDockComponent> {
    const fixture = TestBed.createComponent(InventoryDockComponent);
    fixture.componentRef.setInput('view', seed);
    fixture.componentRef.setInput('chosen', over.chosen ?? []);
    fixture.componentRef.setInput('total', over.total ?? 0);
    for (const [name, value] of Object.entries(over)) {
      if (name !== 'chosen' && name !== 'total') fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
    return fixture;
  }

  function root(fixture: ComponentFixture<InventoryDockComponent>): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function button(fixture: ComponentFixture<InventoryDockComponent>): HTMLButtonElement {
    const found = root(fixture).querySelector<HTMLButtonElement>('.action button');
    if (!found) throw new Error('the equip button was not rendered');
    return found;
  }

  it('follows the theme of the app instead of forcing a dark scene', () => {
    const fixture = render();
    expect(root(fixture).classList.contains('rm-dark')).toBe(false);
    expect(root(fixture).hasAttribute('data-theme')).toBe(false);
  });

  it('shows the lives over the maximum, or alone while the maximum is unknown', () => {
    expect(root(render({ maxLives: 5 })).textContent).toContain('3 de 5 vidas');
    expect(root(render({ maxLives: null })).textContent).toContain('3 vidas');
  });

  it('draws every life and says why when the account has more than the new maximum', () => {
    // Lowering the maximum keeps the lives an account already has: 3 lives against a maximum of 2.
    const fixture = render({ maxLives: 2 });
    expect(root(fixture).textContent).toContain('3 vidas (el máximo del curso ahora es 2)');
    expect(root(fixture).textContent).not.toContain('3 de 2 vidas');
    expect(root(fixture).querySelectorAll('app-lives app-pixel-icon')).toHaveLength(3);
  });

  it('makes the team tiles inert while the selection is being saved', () => {
    const chosen = [{ stack: stacks[0], count: 1 }];
    const idle = render({ chosen, total: 1 });
    expect(root(idle).querySelector('.team')?.hasAttribute('inert')).toBe(false);
    const saving = render({ chosen, total: 1, saving: true });
    expect(root(saving).querySelector('.team')?.hasAttribute('inert')).toBe(true);
  });

  it('lists the picked items as tiles and tells what to do with them', () => {
    const fixture = render({ chosen: [{ stack: stacks[0], count: 1 }], total: 1 });
    expect(root(fixture).querySelectorAll('.team generic-item-tile')).toHaveLength(1);
    expect(root(fixture).textContent).toContain('sacar una unidad');
  });

  describe('team groups', () => {
    /** One picked item of each scope: general, theoretical, no-exams and practical. */
    const chosen = stacks.map(stack => ({ stack, count: 1 }));

    function groupsOf(fixture: ComponentFixture<InventoryDockComponent>): string[] {
      return Array.from(root(fixture).querySelectorAll('.group')).map(group =>
        (group.querySelector('generic-badge')?.textContent ?? '').trim(),
      );
    }

    it('tells apart what is for practical and for theoretical challenges', () => {
      const fixture = render({ chosen, total: 4 });
      expect(groupsOf(fixture)).toEqual([
        'Todos los desafíos',
        'Prácticos',
        'Teóricos',
        'Solo ejercicios',
      ]);
    });

    it('puts every item under its own kind and counts the units of each', () => {
      const fixture = render({
        chosen: [
          { stack: stacks.find(s => s.scope === 'PRACTICAL_ONLY') ?? stacks[0], count: 2 },
          { stack: stacks.find(s => s.scope === 'THEORETICAL_ONLY') ?? stacks[0], count: 1 },
        ],
        total: 3,
      });
      const [practical, theoretical] = Array.from(root(fixture).querySelectorAll('.group'));
      expect(practical.querySelectorAll('generic-item-tile')).toHaveLength(1);
      expect(practical.querySelector('.group-count')?.textContent?.trim()).toBe('2');
      expect(theoretical.querySelector('.group-count')?.textContent?.trim()).toBe('1');
    });

    it('does not list a kind with nothing picked', () => {
      const practical = stacks.find(s => s.scope === 'PRACTICAL_ONLY') ?? stacks[0];
      const fixture = render({ chosen: [{ stack: practical, count: 1 }], total: 1 });
      expect(groupsOf(fixture)).toEqual(['Prácticos']);
    });
  });

  it('asks the student to pick something while the team is empty', () => {
    expect(root(render()).textContent).toContain('Todavía no elegiste ítems');
  });

  it('emits the item of the tile that was pressed', () => {
    const fixture = render({ chosen: [{ stack: stacks[0], count: 1 }], total: 1 });
    const dropped: AccountingItem[] = [];
    fixture.componentInstance.dropped.subscribe(stack => dropped.push(stack));
    root(fixture).querySelector<HTMLButtonElement>('.team generic-item-tile button')?.click();
    expect(dropped).toEqual([stacks[0]]);
  });

  describe('equip button', () => {
    it('is off until the selection changes', () => {
      expect(button(render({ dirty: false, total: 2 })).disabled).toBe(true);
    });

    it('counts the picked units and emits equip once it is on', () => {
      const fixture = render({ dirty: true, total: 2 });
      let equips = 0;
      fixture.componentInstance.equip.subscribe(() => equips++);
      expect(button(fixture).textContent).toContain('Equipar (2)');
      button(fixture).click();
      expect(equips).toBe(1);
    });

    it('offers to save the team when nothing is picked', () => {
      expect(button(render({ dirty: true, total: 0 })).textContent).toContain('Guardar equipo');
    });

    it('is off while saving and says so', () => {
      const fixture = render({ dirty: true, total: 2, saving: true });
      expect(button(fixture).disabled).toBe(true);
      expect(button(fixture).textContent).toContain('Guardando');
    });

    it('is off when the data is out of date, with the reason', () => {
      const fixture = render({ dirty: true, total: 2, locked: true });
      expect(button(fixture).disabled).toBe(true);
      expect(root(fixture).textContent).toContain(
        'Tocá «volver a intentar» para actualizarlos y poder equipar',
      );
    });
  });

  it('says the team is full when no other unit fits', () => {
    expect(root(render({ full: true })).textContent).toContain('Tu equipo está lleno');
  });

  describe('row of a general item', () => {
    const general = stacks.find(stack => stack.scope === 'ALL');
    const moves = (theoretical: boolean): ChosenStack['moves'] => [
      { row: 'PRACTICAL', allowed: true },
      { row: 'THEORETICAL', allowed: theoretical },
    ];
    const picker = (fixture: ComponentFixture<InventoryDockComponent>): DebugElement | undefined =>
      fixture.debugElement.query(By.directive(GenericSegmented)) ?? undefined;

    it('shows Prácticos and Teóricos with the row it is in, and explains it', () => {
      if (!general) throw new Error('the seed has no general item');
      const fixture = render({
        chosen: [{ stack: general, count: 1, row: 'PRACTICAL', moves: moves(true) }],
        total: 1,
      });
      const segmented = picker(fixture)?.componentInstance as GenericSegmented | undefined;

      expect(segmented?.options().map(option => option.label)).toEqual(['Prácticos', 'Teóricos']);
      expect(segmented?.value()).toBe('PRACTICAL');
      expect(root(fixture).textContent).toContain('Un ítem general sirve solo en los desafíos');
    });

    it('asks to move the item, and disables a row without room', () => {
      if (!general) throw new Error('the seed has no general item');
      const fixture = render({
        chosen: [{ stack: general, count: 1, row: 'PRACTICAL', moves: moves(false) }],
        total: 1,
      });
      const emitted: RowMove[] = [];
      fixture.componentInstance.moved.subscribe(move => emitted.push(move));
      const segmented = picker(fixture);

      expect((segmented?.componentInstance as GenericSegmented).options()[1].disabled).toBe(true);
      segmented?.triggerEventHandler('valueChange', 'THEORETICAL');
      expect(emitted).toEqual([]);

      fixture.componentRef.setInput('chosen', [
        { stack: general, count: 1, row: 'PRACTICAL', moves: moves(true) },
      ]);
      fixture.detectChanges();
      picker(fixture)?.triggerEventHandler('valueChange', 'THEORETICAL');
      expect(emitted).toEqual([{ stack: general, row: 'THEORETICAL' }]);
    });

    it('has no row picker for an item with a single row', () => {
      const scoped = stacks.find(stack => stack.scope !== 'ALL');
      if (!scoped) throw new Error('the seed has no scoped item');
      const fixture = render({ chosen: [{ stack: scoped, count: 1, moves: [] }], total: 1 });

      expect(picker(fixture)).toBeUndefined();
    });
  });
});
