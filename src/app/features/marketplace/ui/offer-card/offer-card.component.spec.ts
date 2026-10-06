import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { AppearanceService, GenericIcon } from '@2026-p4-fe/ui';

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

    const front = host.querySelector<HTMLElement>('.offer-face-front');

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
    const front = host.querySelector<HTMLElement>('.offer-face-front');
    const back = host.querySelector<HTMLElement>('.offer-face-back');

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

  it('disables purchase and says why when the course is closed, keeping the offer visible', () => {
    fixture.componentRef.setInput('offer', offer);
    fixture.componentRef.setInput('courseClosed', true);
    fixture.detectChanges();

    const button = host.querySelector<HTMLButtonElement>('app-purchase-button button');
    expect(button?.disabled).toBe(true);
    expect(button?.textContent).toContain('Curso cerrado');
    expect(host.textContent).not.toContain('Agotado');
  });

  it('disables editing a professor offer when the course is closed', () => {
    fixture.componentRef.setInput('variant', 'professor');
    fixture.componentRef.setInput('offer', { ...offer, totalStock: 10 });
    fixture.componentRef.setInput('administration', { active: true, unitsSold: 6 });
    fixture.componentRef.setInput('courseClosed', true);
    fixture.detectChanges();

    expect(host.querySelector<HTMLButtonElement>('.edit-action button')?.disabled).toBe(true);
  });

  it('uses the red family treatment for life offers', () => {
    fixture.componentRef.setInput('offer', { ...offer, itemType: 'LIFE' });
    fixture.detectChanges();

    expect(host.getAttribute('data-tone')).toBe('red');
  });

  it('keeps inactive professor offers editable without exposing purchase controls', () => {
    fixture.componentRef.setInput('variant', 'professor');
    fixture.componentRef.setInput('offer', { ...offer, active: false, totalStock: 10 });
    fixture.componentRef.setInput('administration', { active: false, unitsSold: 6 });
    let editedId: number | undefined;
    fixture.componentInstance.edit.subscribe(id => (editedId = id));
    fixture.detectChanges();

    expect(host.getAttribute('data-role')).toBe('professor');
    expect(host.querySelector('app-purchase-button')).toBeNull();
    expect(host.querySelector('.offer-face-front')?.textContent).toContain('Inactiva');
    expect(host.textContent).toContain('4 / 10 disponibles');
    const editButton = host.querySelector<HTMLButtonElement>('.edit-action button');
    expect(editButton?.disabled).toBe(false);
    editButton?.click();
    expect(editedId).toBe(offer.id);
  });

  it('shows an expired professor offer as expired with its deadline, even if still flagged active', () => {
    fixture.componentRef.setInput('variant', 'professor');
    fixture.componentRef.setInput('offer', offer);
    fixture.componentRef.setInput('administration', {
      active: true,
      unitsSold: 0,
      publicationExpiresAt: '2020-01-02T12:05:00',
    });
    fixture.detectChanges();

    expect(host.querySelector('.offer-face-front')?.textContent).toContain('Vencida');
    const back = host.querySelector('.offer-face-back')?.textContent ?? '';
    expect(back).toContain('Venció el');
    expect(back).toContain('02/01/2020');
  });

  it('shows when a still-running publication ends', () => {
    fixture.componentRef.setInput('variant', 'professor');
    fixture.componentRef.setInput('offer', offer);
    fixture.componentRef.setInput('administration', {
      active: true,
      unitsSold: 0,
      publicationExpiresAt: '2999-12-31T12:00:00',
    });
    fixture.detectChanges();

    expect(host.querySelector('.offer-face-front')?.textContent).toContain('Activa');
    const back = host.querySelector('.offer-face-back')?.textContent ?? '';
    expect(back).toContain('Publicada hasta');
    expect(back).toContain('31/12/2999');
  });

  it('shows administration on the reverse and emits the same edit id from both faces', () => {
    fixture.componentRef.setInput('variant', 'professor');
    fixture.componentRef.setInput('offer', offer);
    fixture.componentRef.setInput('administration', {
      active: true,
      unitsSold: 6,
      itemValidityDays: 7,
    });
    let editedId: number | undefined;
    fixture.componentInstance.edit.subscribe(id => (editedId = id));
    fixture.detectChanges();

    host.querySelector<HTMLButtonElement>('.detail-action button')?.click();
    fixture.detectChanges();
    const reverse = host.querySelector<HTMLElement>('.offer-face-back');
    expect(reverse?.hasAttribute('inert')).toBe(false);
    expect(reverse?.textContent).toContain('Vendidas');
    expect(reverse?.textContent).toContain('7 días');
    expect(reverse?.textContent).toContain(offer.description ?? '');
    expect(host.querySelector('generic-modal')).toBeNull();
    reverse?.querySelector<HTMLButtonElement>('.edit-action button')?.click();
    expect(editedId).toBe(offer.id);

    reverse?.querySelector<HTMLButtonElement>('.back-action button')?.click();
    fixture.detectChanges();
    expect(reverse?.hasAttribute('inert')).toBe(true);
    expect(host.querySelector('.offer-face-front')?.hasAttribute('inert')).toBe(false);
  });

  it('preserves family visuals when switching between student and professor variants', () => {
    fixture.componentRef.setInput('offer', { ...offer, itemType: 'BOOST_XP' });
    fixture.detectChanges();
    const studentTone = host.getAttribute('data-tone');
    const studentIcon = fixture.debugElement.query(By.directive(GenericIcon))
      .componentInstance as GenericIcon;
    const iconName = studentIcon.name();

    fixture.componentRef.setInput('variant', 'professor');
    fixture.detectChanges();
    const professorIcon = fixture.debugElement.query(By.directive(GenericIcon))
      .componentInstance as GenericIcon;
    expect(host.getAttribute('data-tone')).toBe(studentTone);
    expect(professorIcon.name()).toBe(iconName);
    expect(host.querySelector('app-purchase-button')).toBeNull();

    fixture.componentRef.setInput('variant', 'student');
    fixture.detectChanges();
    expect(host.querySelector('app-purchase-button')).not.toBeNull();
    expect(host.querySelector('.edit-action')).toBeNull();
  });

  it('uses a UI Kit line icon for coin offers in the sober appearance', () => {
    TestBed.inject(AppearanceService).set('sober');
    fixture.componentRef.setInput('offer', { ...offer, itemType: 'BOOST_COINS' });
    fixture.detectChanges();

    expect(host.getAttribute('data-tone')).toBe('gold');
    expect(host.querySelector('.coin-fallback')).toBeNull();
    expect(host.querySelector('app-offer-card-front generic-icon')).not.toBeNull();
    expect(host.querySelector('app-offer-card-back generic-icon')).not.toBeNull();
    const icon = fixture.debugElement.query(By.directive(GenericIcon))
      .componentInstance as GenericIcon;
    expect(icon.name()).toBe('upload');
  });
});
