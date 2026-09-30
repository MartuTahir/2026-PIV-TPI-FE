import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MarketplaceOffer } from '../../data-access/marketplace.models';
import { OfferCardComponent } from './offer-card.component';

describe('OfferCardComponent', () => {
  let fixture: ComponentFixture<OfferCardComponent>;
  let host: HTMLElement;

  const offer: MarketplaceOffer = {
    id: 1,
    courseId: 'course-1',
    templateId: 'shield-base',
    itemType: 'SHIELD',
    name: 'Escudo rúnico',
    description: 'Protege un intento fallido.',
    coinPrice: 350,
    limitedStock: true,
    availableStock: 4,
    badgeLabel: 'Escudo',
    configuration: { effectSummary: 'Absorbe un fallo práctico.' },
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [OfferCardComponent] }).compileComponents();
    fixture = TestBed.createComponent(OfferCardComponent);
    host = fixture.nativeElement as HTMLElement;
  });

  it('renders the public storefront information without item expiration fields', () => {
    fixture.componentRef.setInput('offer', offer);
    fixture.detectChanges();

    expect(host.textContent).toContain('Escudo rúnico');
    expect(host.textContent).toContain('350');
    expect(host.textContent).toContain('4 disponibles');
    expect(host.textContent).toContain('Absorbe un fallo práctico.');
    expect(host.textContent).not.toContain('Protege un intento fallido.');
    expect(host.textContent).not.toContain('Vigencia');
    expect(host.textContent).not.toContain('Vence');
  });

  it('emits the selected offer from the detail action', () => {
    let selectedOffer: MarketplaceOffer | undefined;
    fixture.componentRef.setInput('offer', offer);
    fixture.componentInstance.details.subscribe(value => (selectedOffer = value));
    fixture.detectChanges();

    host.querySelector<HTMLButtonElement>('.detail-action button')?.click();

    expect(selectedOffer).toEqual(offer);
  });

  it('emits a visual purchase intent for an available offer', () => {
    let selectedOffer: MarketplaceOffer | undefined;
    fixture.componentRef.setInput('offer', offer);
    fixture.componentInstance.purchase.subscribe(value => (selectedOffer = value));
    fixture.detectChanges();

    host.querySelector<HTMLButtonElement>('app-purchase-button button')?.click();

    expect(selectedOffer).toEqual(offer);
  });

  it('disables purchase when the offer has no stock', () => {
    fixture.componentRef.setInput('offer', { ...offer, availableStock: 0 });
    fixture.detectChanges();

    expect(host.querySelector<HTMLButtonElement>('app-purchase-button button')?.disabled).toBe(
      true,
    );
    expect(host.textContent).toContain('Agotado');
  });

  it('uses the red family treatment for life offers', () => {
    fixture.componentRef.setInput('offer', { ...offer, itemType: 'LIFE' });
    fixture.detectChanges();

    expect(host.getAttribute('data-tone')).toBe('red');
  });
});
