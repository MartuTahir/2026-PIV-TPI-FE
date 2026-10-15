import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import type { AccountingItem } from '../../data-access/accounting.models';
import { AccountingItemSlotComponent } from './accounting-item-slot.component';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

describe('AccountingItemSlotComponent', () => {
  let fixture: ComponentFixture<AccountingItemSlotComponent>;
  let host: HTMLElement;

  const show = (item: AccountingItem, quantity = 1): void => {
    fixture.componentRef.setInput('item', item);
    fixture.componentRef.setInput('quantity', quantity);
    fixture.detectChanges();
  };
  const tile = (): HTMLButtonElement | null => host.querySelector('generic-item-tile button');

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideSpanishI18n()],
      imports: [AccountingItemSlotComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(AccountingItemSlotComponent);
    host = fixture.nativeElement as HTMLElement;
  });

  it('draws the item with its pixel-art sprite inside a kit item tile', () => {
    show({
      id: 'i1',
      scope: 'ALL',
      name: 'Escudo',
      art: { kind: 'shield', tier: 3 },
      quantity: 1,
    });

    expect(host.querySelector('generic-item-tile generic-item-icon')).not.toBeNull();
    expect(tile()?.getAttribute('aria-label')).toBe('Escudo, 1 unidades');
  });

  it('paints the scope marker of the item', () => {
    show({
      id: 'i1',
      scope: 'PRACTICAL_ONLY',
      name: 'Cofre',
      art: { kind: 'chest', tier: 1 },
      quantity: 1,
    });

    expect(tile()?.classList).toContain('scope-practice');
  });

  it('shows the units when there is more than one', () => {
    show(
      { id: 'i1', scope: 'ALL', name: 'Estrella', art: { kind: 'xp-boost', tier: 1 }, quantity: 2 },
      2,
    );

    expect(host.querySelector('.tpi-qty')?.textContent?.trim()).toBe('×2');
  });

  it('adds the charges left of a multi-use item to its name and its tile', () => {
    show({
      id: 'i2',
      scope: 'ALL',
      name: 'Escudo',
      art: { kind: 'shield', tier: 2 },
      quantity: 1,
      remainingUses: 1,
      maxCharges: 2,
    });

    expect(tile()?.getAttribute('aria-label')).toBe('Escudo · 1/2 usos, 1 unidades');
    expect(host.querySelector('.charges')?.textContent?.trim()).toBe('1/2');
  });

  it('shows no charges for a single-use item', () => {
    show({
      id: 'i4',
      scope: 'ALL',
      name: 'Cofre',
      art: { kind: 'chest', tier: 1 },
      quantity: 1,
      remainingUses: 1,
      maxCharges: 1,
    });

    expect(host.querySelector('.charges')).toBeNull();
  });

  it('marks the picked item and tells the view when it is pressed', () => {
    const picked = vi.fn();
    fixture.componentInstance.picked.subscribe(picked);
    fixture.componentRef.setInput('selected', true);
    show({ id: 'i1', scope: 'ALL', name: 'Cofre', art: { kind: 'chest', tier: 1 }, quantity: 1 });

    tile()?.click();

    expect(tile()?.getAttribute('aria-pressed')).toBe('true');
    expect(picked).toHaveBeenCalledTimes(1);
  });
});
