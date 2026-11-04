import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { ITEM_SCOPE_SECTIONS } from '../../data-access/accounting.models';
import type { AccountingItem } from '../../data-access/accounting.models';
import { InventoryItemPopupComponent } from './inventory-item-popup.component';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

const SHIELD: AccountingItem = {
  id: 'i1',
  scope: 'ALL',
  name: 'Escudo',
  art: { kind: 'shield', tier: 3 },
  quantity: 2,
};
const THEORY = ITEM_SCOPE_SECTIONS.find(section => section.scope === 'THEORETICAL_ONLY')!;

describe('InventoryItemPopupComponent', () => {
  let fixture: ComponentFixture<InventoryItemPopupComponent>;
  let host: HTMLElement;

  const open = (inputs: Record<string, unknown>): void => {
    fixture.componentRef.setInput('item', SHIELD);
    fixture.componentRef.setInput('section', THEORY);
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    fixture.detectChanges();
  };
  const button = (label: string): HTMLButtonElement | undefined =>
    Array.from(host.querySelectorAll<HTMLButtonElement>('generic-button button')).find(b =>
      b.textContent?.includes(label),
    );

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideSpanishI18n()],
      imports: [InventoryItemPopupComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(InventoryItemPopupComponent);
    host = fixture.nativeElement as HTMLElement;
  });

  it('offers "Equipar" for a unit of the list and reports it', () => {
    open({ from: 'pool', free: 2 });
    const equip = vi.fn();
    fixture.componentInstance.equip.subscribe(equip);

    button('Equipar')?.click();

    expect(host.querySelector('[role="dialog"]')?.textContent).toContain('Escudo');
    expect(equip).toHaveBeenCalledTimes(1);
  });

  it('keeps "Equipar" off and says why when the unit has no slot to go to', () => {
    open({ from: 'pool', free: 2, noSlotReason: 'No queda lugar en la mochila.' });

    expect(button('Equipar')?.disabled).toBe(true);
    expect(host.textContent).toContain('No queda lugar en la mochila.');
  });

  it('offers "Quitar" for a unit in a slot and reports it and the close button', () => {
    open({ from: 'slot' });
    const remove = vi.fn();
    const closed = vi.fn();
    fixture.componentInstance.remove.subscribe(remove);
    fixture.componentInstance.closed.subscribe(closed);

    button('Quitar')?.click();
    host.querySelector<HTMLButtonElement>('.popup-close button')?.click();

    expect(remove).toHaveBeenCalledTimes(1);
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('shows the kind of challenge of the item as its badge', () => {
    open({ from: 'pool', free: 2 });
    const badge = host.querySelector('.scope-row generic-badge');

    expect(badge?.textContent?.trim()).toBe('Teóricos');
    expect(host.querySelector('.scope-row .muted')?.textContent).toContain('2 libres');
  });

  it('says "1 libre" for a single free unit, not "1 libres"', () => {
    open({ from: 'pool', free: 1 });

    expect(host.querySelector('.scope-row .muted')?.textContent).toContain('1 libre');
    expect(host.querySelector('.scope-row .muted')?.textContent).not.toContain('1 libres');
  });

  it('points its arrow down when it opens above the tile', () => {
    open({ from: 'pool', above: true, align: 'end' });
    const popup = host.querySelector('.popup');

    expect(popup?.classList.contains('above')).toBe(true);
    expect(popup?.getAttribute('data-align')).toBe('end');
  });
});
