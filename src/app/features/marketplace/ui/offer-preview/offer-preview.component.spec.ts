import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CatalogOfferView } from '../catalog-offer/catalog-offer-view';
import { OfferPreviewComponent } from './offer-preview.component';

const VIEW: CatalogOfferView = {
  id: 1,
  name: 'Escudo Rúnico',
  typeLabel: 'Escudo',
  effect: 'Absorbe hasta 2 fallos',
  price: 350,
  tone: 'primary',
  kind: 'shield',
  tier: 2,
  state: 'ACTIVE',
  statusLabel: 'Activa',
  paused: false,
  stock: { text: '8 de 10 disponibles', urgent: false },
  sold: '2 vendidas',
  publicationExpiry: null,
  facts: [],
};

describe('OfferPreviewComponent', () => {
  let fixture: ComponentFixture<OfferPreviewComponent>;
  const text = (): string =>
    ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [OfferPreviewComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    fixture = TestBed.createComponent(OfferPreviewComponent);
  });

  it('asks for a type while there is no offer to draw', () => {
    fixture.detectChanges();

    expect(text()).toContain('Vista previa local del ítem');
    expect(text()).toContain('Elegí un tipo de ítem para ver la tarjeta.');
    expect((fixture.nativeElement as HTMLElement).querySelector('generic-offer-card')).toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('generic-icon')).not.toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('generic-item-icon')).toBeNull();
  });

  it('draws the student card with stock, never professor facts', () => {
    fixture.componentRef.setInput('offer', VIEW);
    fixture.detectChanges();

    expect(text()).toContain('Escudo Rúnico');
    expect(text()).toContain('8 de 10 disponibles');
    expect(text()).not.toContain('2 vendidas');
    expect(text()).not.toContain('Activa');
  });

  it('draws the picked icon variant instead of the kit sprite', () => {
    const host = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('offer', VIEW);
    fixture.componentRef.setInput('iconVariant', 'emerald');
    fixture.detectChanges();

    const fills = Array.from(host.querySelectorAll('app-item-variant-sprite path')).map(path =>
      path.getAttribute('fill'),
    );
    expect(fills).toContain('#2bc27a');

    fixture.componentRef.setInput('iconVariant', 'amethyst');
    fixture.detectChanges();

    const repainted = Array.from(host.querySelectorAll('app-item-variant-sprite path')).map(path =>
      path.getAttribute('fill'),
    );
    expect(repainted).toContain('#a855f7');
    expect(repainted).not.toContain('#2bc27a');
  });

  it('shows a Comprar action that cannot be pressed', () => {
    fixture.componentRef.setInput('offer', VIEW);
    fixture.detectChanges();

    const buy = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button');
    expect(buy?.textContent).toContain('Comprar');
    expect(buy?.disabled).toBe(true);
  });

  it('prints the description under the card only when there is one', () => {
    fixture.componentRef.setInput('offer', VIEW);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('.desc')).toBeNull();

    fixture.componentRef.setInput('description', 'Te cubre un fallo.');
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('.desc')?.textContent).toContain(
      'Te cubre un fallo.',
    );
  });

  it('clamps long descriptions by default and toggles their accessible expansion', () => {
    fixture.componentRef.setInput('offer', VIEW);
    fixture.componentRef.setInput('description', 'Long description '.repeat(30));
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const description = element.querySelector<HTMLElement>('.desc');
    const toggle = element.querySelector<HTMLButtonElement>('button[aria-controls]');
    expect(description?.classList.contains('desc-collapsed')).toBe(true);
    expect(toggle?.getAttribute('aria-expanded')).toBe('false');
    expect(toggle?.getAttribute('aria-controls')).toBe(description?.id);
    expect(toggle?.textContent?.trim()).toBe('Mostrar más');
    expect(toggle?.type).toBe('button');
    toggle?.click();
    fixture.detectChanges();
    expect(toggle?.getAttribute('aria-expanded')).toBe('true');
    expect(toggle?.textContent?.trim()).toBe('Mostrar menos');
    expect(description?.classList.contains('desc-collapsed')).toBe(false);
    toggle?.click();
    fixture.detectChanges();
    expect(toggle?.getAttribute('aria-expanded')).toBe('false');
  });

  it('does not clamp short descriptions or show an unnecessary toggle', () => {
    fixture.componentRef.setInput('offer', VIEW);
    fixture.componentRef.setInput('description', 'Short description.');
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.desc')?.classList.contains('desc-collapsed')).toBe(false);
    expect(element.querySelector('button[aria-controls]')).toBeNull();
  });

  it('draws the card paused when the offer is not going live', () => {
    fixture.componentRef.setInput('offer', VIEW);
    fixture.detectChanges();
    const card = (): Element | null =>
      (fixture.nativeElement as HTMLElement).querySelector('.tpi-offer-card');
    expect(card()?.classList).not.toContain('tpi-is-paused');

    fixture.componentRef.setInput('paused', true);
    fixture.detectChanges();

    expect(card()?.classList).toContain('tpi-is-paused');
    expect(card()?.textContent).not.toContain('Pausada');
  });

  it('renders a full 50-character name without spaces, wrapped instead of clipped', () => {
    const name = 'W'.repeat(50);
    fixture.componentRef.setInput('offer', { ...VIEW, name });
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const heading = element.querySelector('.tpi-offer-name');
    const card = element.querySelector('generic-offer-card');
    if (!heading || !card) throw new Error('No offer card name');

    expect(heading.textContent?.trim()).toBe(name);
    // The kit leaves the name without a break rule: the card lets it break anywhere.
    expect(getComputedStyle(card).overflowWrap).toBe('anywhere');
    expect(getComputedStyle(heading).whiteSpace).not.toBe('nowrap');
    expect(getComputedStyle(heading).textOverflow).not.toBe('ellipsis');
    expect(heading.className).not.toMatch(/ellipsis|truncate|clamp/);
  });
});
