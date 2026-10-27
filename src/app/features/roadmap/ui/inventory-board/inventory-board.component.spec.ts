import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { InventoryBoardComponent } from './inventory-board.component';
import type { AccountingItem } from '../../../accounting/data-access/accounting.models';
import { equippableStacks } from '../../data-access/inventory/inventory-equipment';
import type { InventoryItemView } from '../../data-access/inventory/inventory.models';
import { tooltipOf } from '../../../../testing/tooltip.testing';

function unit(id: string, over: Partial<InventoryItemView> = {}): InventoryItemView {
  return {
    itemInstanceId: id,
    catalogItemId: 'shield',
    itemName: 'Escudo',
    itemType: 'SHIELD',
    itemEffect: 'ABSORB_FAILURE',
    applicableChallengeScope: 'ALL',
    status: 'AVAILABLE',
    maxCharges: 1,
    remainingUses: 1,
    ...over,
  };
}

describe('InventoryBoardComponent', () => {
  let stacks: AccountingItem[];

  beforeEach(async () => {
    stacks = equippableStacks([
      unit('s-1'),
      unit('s-2'),
      unit('s-3'),
      unit('x-1', { catalogItemId: 'xp', itemName: 'Doble XP', itemType: 'BOOST_XP' }),
    ]);
    await TestBed.configureTestingModule({
      imports: [InventoryBoardComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
  });

  function render(
    over: Partial<{
      stacks: AccountingItem[];
      selection: ReadonlySet<string>;
      blocked: ReadonlySet<string>;
      removing: ReadonlySet<string>;
      locked: boolean;
    }> = {},
  ): ComponentFixture<InventoryBoardComponent> {
    const fixture = TestBed.createComponent(InventoryBoardComponent);
    fixture.componentRef.setInput('stacks', over.stacks ?? stacks);
    fixture.componentRef.setInput('selection', over.selection ?? new Set<string>());
    if (over.blocked) fixture.componentRef.setInput('blocked', over.blocked);
    if (over.removing) fixture.componentRef.setInput('removing', over.removing);
    if (over.locked !== undefined) fixture.componentRef.setInput('locked', over.locked);
    fixture.detectChanges();
    return fixture;
  }

  function tiles(fixture: ComponentFixture<InventoryBoardComponent>): HTMLButtonElement[] {
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('generic-item-tile button'),
    );
  }

  function text(fixture: ComponentFixture<InventoryBoardComponent>): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  it('draws one tile per item and counts the units of the board', () => {
    const fixture = render();
    expect(tiles(fixture)).toHaveLength(2);
    expect(text(fixture)).toContain('2 ítems distintos · 4 unidades');
  });

  it('tells how many units of an item are picked, only when it has several', () => {
    const fixture = render({ selection: new Set(['s-1', 's-2', 'x-1']) });
    const t = text(fixture);
    expect(t).toContain('2/3');
    expect(t).not.toContain('1/1');
  });

  it('shows no count while nothing of the item is picked', () => {
    expect(text(render())).not.toMatch(/\d\/3/);
  });

  it('names every item under its tile', () => {
    const names = Array.from((render().nativeElement as HTMLElement).querySelectorAll('.name')).map(
      name => name.textContent?.trim(),
    );
    expect(names).toEqual(['Escudo', 'Doble XP']);
  });

  it('offers every type of challenge plus all of them', () => {
    const labels = Array.from(
      (render().nativeElement as HTMLElement).querySelectorAll('generic-segmented button'),
    ).map(option => option.textContent?.trim());
    expect(labels).toEqual(['Todos', 'Prácticos', 'Teóricos', 'Solo ejercicios']);
  });

  it('writes the chosen type into the filter', () => {
    const fixture = render();
    const options = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
        'generic-segmented button',
      ),
    );
    options.find(option => option.textContent?.includes('Teóricos'))?.click();
    expect(fixture.componentInstance.filter()).toBe('THEORETICAL_ONLY');
  });

  describe('focus after a press', () => {
    function pressWith(detail: number): HTMLButtonElement {
      const fixture = render();
      const tile = tiles(fixture)[0];
      tile.focus();
      expect(document.activeElement).toBe(tile);
      tile.dispatchEvent(new MouseEvent('click', { bubbles: true, detail }));
      return tile;
    }

    it('gives the focus back after a press with the pointer, so the tooltip closes', () => {
      const tile = pressWith(1);
      expect(document.activeElement).not.toBe(tile);
    });

    it('keeps the focus after a press with the keyboard', () => {
      const tile = pressWith(0);
      expect(document.activeElement).toBe(tile);
    });
  });

  describe('tooltip action', () => {
    /** Text of the tooltip the first tile opens when it gets the focus. */
    function tipOfFirst(fixture: ComponentFixture<InventoryBoardComponent>): string {
      tiles(fixture)[0].focus();
      tiles(fixture)[0].dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      fixture.detectChanges();
      const tip = tooltipOf(tiles(fixture)[0])?.querySelector('.tip-action');
      return tip?.textContent?.trim() ?? '';
    }

    it('offers one more unit while the item has units left and room', () => {
      expect(tipOfFirst(render())).toContain('sumar otra unidad');
    });

    it('says it takes the item out when the next press does, instead of offering one more', () => {
      const fixture = render({
        selection: new Set(stacks[0].instanceIds),
        removing: new Set([stacks[0].id]),
      });
      const tip = tipOfFirst(fixture);
      expect(tip).toContain('sacarlo de tu equipo');
      expect(tip).not.toContain('sumar otra unidad');
    });
  });

  it('emits the item that was pressed', () => {
    const fixture = render();
    const pressed: AccountingItem[] = [];
    fixture.componentInstance.pressed.subscribe(stack => pressed.push(stack));
    tiles(fixture)[1].click();
    expect(pressed).toEqual([stacks[1]]);
  });

  it('emits nothing while the data is out of date', () => {
    const fixture = render({ locked: true });
    const pressed: AccountingItem[] = [];
    fixture.componentInstance.pressed.subscribe(stack => pressed.push(stack));
    tiles(fixture)[0].click();
    expect(pressed).toHaveLength(0);
  });

  it('dims the items that cannot take one more unit', () => {
    const fixture = render({ blocked: new Set([stacks[1].id]) });
    const cells = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.cell'));
    expect(cells.map(cell => cell.classList.contains('blocked'))).toEqual([false, true]);
  });

  it('says nothing matches when there is no item to draw', () => {
    const fixture = render({ stacks: [] });
    expect(tiles(fixture)).toHaveLength(0);
    expect(text(fixture)).toContain('Ningún ítem coincide');
  });

  it('writes what the search field holds into the query', () => {
    const fixture = render();
    const input = (fixture.nativeElement as HTMLElement).querySelector('input');
    if (!input) throw new Error('the search field was not rendered');
    input.value = 'xp';
    input.dispatchEvent(new Event('input'));
    expect(fixture.componentInstance.query()).toBe('xp');
  });
});
