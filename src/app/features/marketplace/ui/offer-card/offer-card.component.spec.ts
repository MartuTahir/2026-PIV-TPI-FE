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

    const front = host.querySelector<HTMLElement>('.offer-face--front');

    expect(front?.textContent).toContain('Escudo rúnico');
    expect(front?.textContent).toContain('350');
    expect(front?.textContent).toContain('4 disponibles');
    expect(front?.textContent).toContain('Absorbe un fallo práctico.');
    expect(front?.textContent).not.toContain('Protege un intento fallido.');
    expect(front?.textContent).not.toContain('Vigencia');
    expect(front?.textContent).not.toContain('Vence');
  });

  it('flips in place to show the complete detail and returns to the storefront face', () => {
    fixture.componentRef.setInput('offer', offer);
    fixture.detectChanges();

    host.querySelector<HTMLButtonElement>('.detail-action button')?.click();
    fixture.detectChanges();

    const shell = host.querySelector<HTMLElement>('.flip-shell');
    const front = host.querySelector<HTMLElement>('.offer-face--front');
    const back = host.querySelector<HTMLElement>('.offer-face--back');

    expect(shell?.classList.contains('is-flipped')).toBe(true);
    expect(front?.getAttribute('aria-hidden')).toBe('true');
    expect(front?.hasAttribute('inert')).toBe(true);
    expect(back?.getAttribute('aria-hidden')).toBe('false');
    expect(back?.hasAttribute('inert')).toBe(false);
    expect(back?.textContent).toContain('Protege un intento fallido.');

    host.querySelector<HTMLButtonElement>('.back-action button')?.click();
    fixture.detectChanges();

    expect(shell?.classList.contains('is-flipped')).toBe(false);
    expect(front?.hasAttribute('inert')).toBe(false);
    expect(back?.hasAttribute('inert')).toBe(true);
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

  it('keeps a visible coin fallback available for the sober UI Kit appearance', () => {
    fixture.componentRef.setInput('offer', { ...offer, itemType: 'BOOST_COINS' });
    fixture.detectChanges();

    expect(host.getAttribute('data-tone')).toBe('gold');
    expect(host.querySelectorAll('.coin-fallback').length).toBe(2);
    expect(host.querySelector('.icon-frame generic-icon')).not.toBeNull();
    expect(host.querySelector('.back-icon generic-icon')).not.toBeNull();
  });
});
