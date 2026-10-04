import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { InventoryItemCardComponent } from './inventory-item-card.component';
import type { InventoryItemView } from '../../data-access/inventory/inventory.models';

function item(over: Partial<InventoryItemView> = {}): InventoryItemView {
  return {
    itemInstanceId: 'inst-1',
    catalogItemId: 'ITEM-X',
    itemName: 'Vida extra',
    itemType: 'LIFE',
    itemEffect: 'Recupera una vida.',
    applicableChallengeScope: 'Todos',
    status: 'AVAILABLE',
    maxCharges: 3,
    remainingUses: 2,
    ...over,
  };
}

describe('InventoryItemCardComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [InventoryItemCardComponent],
    }).compileComponents();
  });

  function render(
    value: InventoryItemView,
    freeLives: number,
  ): ComponentFixture<InventoryItemCardComponent> {
    const fixture = TestBed.createComponent(InventoryItemCardComponent);
    fixture.componentRef.setInput('item', value);
    fixture.componentRef.setInput('freeLives', freeLives);
    fixture.detectChanges();
    return fixture;
  }

  function text(fixture: ComponentFixture<InventoryItemCardComponent>): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  function buttons(fixture: ComponentFixture<InventoryItemCardComponent>): HTMLButtonElement[] {
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button'));
  }

  it('shows the name, the effect, the scope and the remaining uses', () => {
    const t = text(render(item(), 1));
    expect(t).toContain('Vida extra');
    expect(t).toContain('Recupera una vida.');
    expect(t).toContain('Todos');
    expect(t).toContain('2 / 3');
  });

  it('offers "equipar" for an available item and emits the instance id', () => {
    const fixture = render(item(), 1);
    const emitted: string[] = [];
    fixture.componentInstance.equip.subscribe(id => emitted.push(id));

    const equip = buttons(fixture).find(b => b.textContent?.includes('equipar'));
    expect(equip).toBeDefined();
    expect(equip?.disabled).toBe(false);
    equip?.click();
    expect(emitted).toEqual(['inst-1']);
  });

  it('swaps to "desequipar" for an equipped item and emits the instance id', () => {
    const fixture = render(item({ status: 'EQUIPPED' }), 1);
    const emitted: string[] = [];
    fixture.componentInstance.unequip.subscribe(id => emitted.push(id));

    const unequip = buttons(fixture).find(b => b.textContent?.includes('desequipar'));
    expect(unequip).toBeDefined();
    unequip?.click();
    expect(emitted).toEqual(['inst-1']);
  });

  it('disables "equipar" and explains why when no life is free', () => {
    const fixture = render(item(), 0);
    const equip = buttons(fixture).find(b => b.textContent?.includes('equipar'));
    expect(equip?.disabled).toBe(true);
    expect(text(fixture)).toContain('No tenés vidas libres');
  });

  it('disables "equipar" and explains why when there are no uses left', () => {
    const fixture = render(item({ remainingUses: 0 }), 1);
    const equip = buttons(fixture).find(b => b.textContent?.includes('equipar'));
    expect(equip?.disabled).toBe(true);
    expect(text(fixture)).toContain('Sin usos restantes');
  });

  it('shows a pending label and blocks the button while busy', () => {
    const fixture = render(item(), 1);
    fixture.componentRef.setInput('busy', true);
    fixture.detectChanges();
    const equip = buttons(fixture).find(b => b.textContent?.includes('equipando'));
    expect(equip).toBeDefined();
    expect(equip?.disabled).toBe(true);
  });

  it('labels a known status in Spanish', () => {
    expect(text(render(item({ status: 'CONSUMED' }), 1))).toContain('consumido');
  });

  it('renders an unknown status verbatim instead of failing', () => {
    // T-35.1 types `status` as a free String on the backend.
    const t = text(render(item({ status: 'LEGACY_UNKNOWN' }), 1));
    expect(t).toContain('LEGACY_UNKNOWN');
  });
});
