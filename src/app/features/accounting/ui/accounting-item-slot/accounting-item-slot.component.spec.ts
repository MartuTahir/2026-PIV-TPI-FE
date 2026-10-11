import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AccountingItemSlotComponent } from './accounting-item-slot.component';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';

describe('AccountingItemSlotComponent', () => {
  let fixture: ComponentFixture<AccountingItemSlotComponent>;
  let host: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideSpanishI18n()],
      imports: [AccountingItemSlotComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(AccountingItemSlotComponent);
    host = fixture.nativeElement as HTMLElement;
  });

  it('renders an empty dashed drop zone when there is no item', () => {
    fixture.detectChanges();

    expect(host.querySelector('.tile.empty')).not.toBeNull();
    expect(host.querySelector('generic-card')).toBeNull();
  });

  it('renders the item as a library card with icon and accessible label', () => {
    fixture.componentRef.setInput('item', {
      id: 'i1',
      scope: 'ALL',
      name: 'Cofre',
      icon: 'chest',
      quantity: 1,
    });
    fixture.detectChanges();

    expect(host.querySelector('generic-card generic-icon')).not.toBeNull();
    expect(host.querySelector('.tile')?.getAttribute('aria-label')).toBe('Cofre');
  });

  it('shows the quantity badge only when there is more than one unit', () => {
    fixture.componentRef.setInput('item', {
      id: 'i1',
      scope: 'ALL',
      name: 'Estrella',
      icon: 'star',
      quantity: 2,
    });
    fixture.detectChanges();
    expect(host.querySelector('generic-badge.quantity')).toBeNull();

    fixture.componentRef.setInput('quantity', 2);
    fixture.detectChanges();
    expect(host.querySelector('generic-badge.quantity')?.textContent?.trim()).toBe('x2');
  });

  it('adds remaining charges of multi-use items to the tooltip', () => {
    fixture.componentRef.setInput('item', {
      id: 'i2',
      scope: 'ALL',
      name: 'Escudo',
      icon: 'lock',
      quantity: 1,
      remainingUses: 1,
      maxCharges: 2,
    });
    fixture.detectChanges();

    expect(host.querySelector('.tile')?.getAttribute('aria-label')).toBe('Escudo · 1/2 usos');
  });

  it('shows the charges left of a multi-use item on the tile', () => {
    fixture.componentRef.setInput('item', {
      id: 'i3',
      scope: 'ALL',
      name: 'Escudo',
      icon: 'lock',
      quantity: 1,
      remainingUses: 1,
      maxCharges: 2,
    });
    fixture.detectChanges();

    expect(host.querySelector('.charges')?.textContent?.trim()).toBe('1/2');
  });

  it('shows no charges for a single-use item', () => {
    fixture.componentRef.setInput('item', {
      id: 'i4',
      scope: 'ALL',
      name: 'Cofre',
      icon: 'chest',
      quantity: 1,
      remainingUses: 1,
      maxCharges: 1,
    });
    fixture.detectChanges();

    expect(host.querySelector('.charges')).toBeNull();
  });
});
