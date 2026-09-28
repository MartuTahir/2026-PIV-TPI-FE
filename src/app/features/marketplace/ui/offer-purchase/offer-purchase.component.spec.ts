import { ComponentFixture, TestBed } from '@angular/core/testing';

import { OfferPurchaseComponent } from './offer-purchase.component';

describe('OfferPurchaseComponent', () => {
  let fixture: ComponentFixture<OfferPurchaseComponent>;
  let host: HTMLElement;
  let purchaseCount: number;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [OfferPurchaseComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(OfferPurchaseComponent);
    host = fixture.nativeElement as HTMLElement;
    purchaseCount = 0;
    fixture.componentInstance.purchase.subscribe(() => (purchaseCount += 1));
    fixture.detectChanges();
  });

  function setInput(name: 'processing' | 'disabled' | 'errorMessage', value: unknown): void {
    fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
  }

  it('renders the confirm purchase button', () => {
    const button = host.querySelector('app-purchase-button button');

    expect(button?.textContent).toContain('Confirmar compra');
    expect((button as HTMLButtonElement | null)?.disabled).toBe(false);
  });

  it('emits purchase when the student confirms', () => {
    host.querySelector<HTMLButtonElement>('app-purchase-button button')?.click();

    expect(purchaseCount).toBe(1);
  });

  it('forwards the processing state to the purchase button', () => {
    setInput('processing', true);

    expect(host.querySelector<HTMLButtonElement>('button')?.disabled).toBe(true);
    expect(host.querySelector('generic-spinner')).not.toBeNull();
  });

  it('forwards the disabled state to the purchase button', () => {
    setInput('disabled', true);

    host.querySelector<HTMLButtonElement>('button')?.click();

    expect(host.querySelector<HTMLButtonElement>('button')?.disabled).toBe(true);
    expect(purchaseCount).toBe(0);
  });

  it('shows no error callout while there is no error', () => {
    expect(host.querySelector('generic-callout')).toBeNull();
  });

  it('shows the error message in a red callout and hides it once cleared', () => {
    setInput('errorMessage', 'Esta oferta ya no está disponible.');

    const callout = host.querySelector('generic-callout');
    expect(callout?.getAttribute('tone')).toBe('red');
    expect(callout?.textContent).toContain('No pudimos completar la compra');
    expect(callout?.textContent).toContain('Esta oferta ya no está disponible.');

    setInput('errorMessage', null);

    expect(host.querySelector('generic-callout')).toBeNull();
  });
});
