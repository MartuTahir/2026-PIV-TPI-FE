import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AccountingItemSlotComponent } from './accounting-item-slot.component';

describe('AccountingItemSlotComponent', () => {
  let fixture: ComponentFixture<AccountingItemSlotComponent>;
  let host: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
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
      type: 'general',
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
      type: 'general',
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
      type: 'general',
      name: 'Escudo',
      icon: 'lock',
      quantity: 1,
      remainingUses: 1,
      maxCharges: 2,
    });
    fixture.detectChanges();

    expect(host.querySelector('.tile')?.getAttribute('aria-label')).toBe('Escudo · 1/2 usos');
  });

  it('shows a close button only when removable and emits remove on click', () => {
    fixture.componentRef.setInput('item', {
      id: 'i3',
      type: 'general',
      name: 'Cofre',
      icon: 'chest',
      quantity: 1,
    });
    fixture.detectChanges();
    expect(host.querySelector('.remove-btn')).toBeNull();

    fixture.componentRef.setInput('removable', true);
    fixture.detectChanges();
    let removed = 0;
    fixture.componentInstance.remove.subscribe(() => removed++);
    const button = host.querySelector<HTMLButtonElement>('.remove-btn');
    expect(button?.querySelector('generic-icon')).not.toBeNull();
    expect(button?.getAttribute('aria-label')).toBe('Desequipar Cofre');

    button?.click();
    expect(removed).toBe(1);
  });
});
