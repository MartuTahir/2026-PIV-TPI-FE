import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MarketplaceOffer } from '../../data-access/marketplace.models';
import { PurchaseOutcome } from '../../data-access/purchase-outcome';
import { OfferDetailModalComponent } from './offer-detail-modal.component';

const OFFER: MarketplaceOffer = {
  id: 7,
  courseId: 'course-1',
  templateId: 'tpl-shield',
  itemType: 'SHIELD',
  name: 'Escudo Rúnico',
  description: 'Protege tu racha.',
  coinPrice: 350,
  limitedStock: true,
  availableStock: 3,
  configuration: { effectSummary: 'Absorbe 2 golpes' },
};

@Component({
  standalone: true,
  imports: [OfferDetailModalComponent],
  template: `
    <app-offer-detail-modal
      [offer]="offer()"
      [balance]="balance()"
      [outcome]="outcome()"
      [failed]="failed()"
      [(open)]="isOpen"
    >
      <button footer type="button" class="projected-action">Acción</button>
    </app-offer-detail-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class ModalHostComponent {
  readonly offer = signal<MarketplaceOffer>(OFFER);
  readonly balance = signal<number | null | undefined>(1240);
  readonly isOpen = signal(false);
  readonly outcome = signal<PurchaseOutcome | null>(null);
  readonly failed = signal(false);
}

describe('OfferDetailModalComponent', () => {
  let fixture: ComponentFixture<ModalHostComponent>;
  let host: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ModalHostComponent],
      providers: [provideSpanishI18n(), provideSpanishI18n()],
    }).compileComponents();

    fixture = TestBed.createComponent(ModalHostComponent);
    host = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  function open(): void {
    fixture.componentInstance.isOpen.set(true);
    fixture.detectChanges();
  }

  it('renders nothing while closed', () => {
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    expect(host.querySelector('.projected-action')).toBeNull();
  });

  it('renders the offer details when open', () => {
    open();

    const dialog = host.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain('Escudo Rúnico');
    expect(dialog?.textContent).toContain('Absorbe 2 golpes');
  });

  function setOffer(patch: Partial<MarketplaceOffer>): void {
    fixture.componentInstance.offer.set({ ...OFFER, ...patch });
    open();
  }

  function balanceText(): string {
    return Array.from(host.querySelector('.balance')?.children ?? [])
      .map(child => child.textContent?.replace('menos', '').replace(/\s+/g, ' ').trim())
      .join(' ');
  }

  function fact(label: string): string {
    const row = Array.from(host.querySelectorAll('.facts div')).find(
      item => item.querySelector('dt')?.textContent?.trim() === label,
    );
    return row?.querySelector('dd')?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  }

  it('is titled "Confirmar compra" and can be closed', () => {
    open();

    expect(host.querySelector('[role="dialog"] h2')?.textContent).toContain('Confirmar compra');

    host.querySelector<HTMLButtonElement>('[role="dialog"] header button')?.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.isOpen()).toBe(false);
    expect(host.querySelector('[role="dialog"]')).toBeNull();
  });

  it('shows the item block with its type badge, name, description and art', () => {
    open();

    const item = host.querySelector('.item');
    expect(item?.querySelector('generic-badge')?.textContent).toContain('Escudo');
    expect(item?.querySelector('h3')?.textContent).toContain('Escudo Rúnico');
    expect(item?.querySelector('p')?.textContent).toContain('Protege tu racha.');
    expect(item?.querySelector('generic-item-icon')).not.toBeNull();
  });

  it('uses the shared type labels', () => {
    setOffer({ itemType: 'BOOST_XP' });
    expect(host.querySelector('.item generic-badge')?.textContent).toContain('Potenciador de XP');

    setOffer({ itemType: 'LIFE' });
    expect(host.querySelector('.item generic-badge')?.textContent).toContain('Vida extra');
  });

  it('shows the effect and the limited availability', () => {
    open();

    expect(fact('Efecto')).toBe('Absorbe 2 golpes');
    expect(fact('Disponibles')).toBe('3');
    setOffer({ totalStock: 10 });
    expect(fact('Disponibles')).toBe('3 de 10');
  });

  it('shows "Sin límite" when the stock is unlimited', () => {
    setOffer({ limitedStock: false, availableStock: null });

    expect(fact('Disponibles')).toBe('Sin límite');
  });

  it('does not show a validity row', () => {
    open();

    const terms = Array.from(host.querySelectorAll('dt')).map(dt => dt.textContent?.trim());
    expect(terms).not.toContain('Vigencia');
  });

  it('shows a validity row when publicationExpiresAt is present', () => {
    setOffer({ publicationExpiresAt: '2026-11-30T23:59:59Z' });

    expect(fact('Vigencia')).toBe('Disponible hasta 30/11/2026');
  });

  it('shows the balance, the price and what is left', () => {
    setOffer({ coinPrice: 400 });

    expect(balanceText()).toBe('Tu saldo 1.240 monedas Precio − 400 monedas Te quedan 840 monedas');
    expect(host.querySelector('.balance .neg')?.textContent).toContain('400');
  });

  it('shows "Te quedan 0 monedas" when the balance equals the price', () => {
    fixture.componentInstance.balance.set(400);
    setOffer({ coinPrice: 400 });

    expect(balanceText()).toContain('Te quedan 0 monedas');
  });

  it('says "Te falta 1 moneda" when exactly one coin is missing', () => {
    fixture.componentInstance.balance.set(399);
    setOffer({ coinPrice: 400 });

    expect(balanceText()).toContain('Te falta 1 moneda');
  });

  it('is a description list and keeps the minus sign for screen readers', () => {
    setOffer({ coinPrice: 400 });

    const list = host.querySelector('dl.balance');
    expect(list?.querySelectorAll(':scope > dt').length).toBe(3);
    expect(list?.querySelectorAll(':scope > dd').length).toBe(3);
    expect(list?.querySelector('.neg .visually-hidden')?.textContent).toContain('menos');
  });

  it('says how many coins are missing when the balance does not reach', () => {
    fixture.componentInstance.balance.set(100);
    setOffer({ coinPrice: 400 });

    expect(balanceText()).toContain('Te faltan 300 monedas');
    expect(balanceText()).not.toContain('Te quedan');
  });

  it('hides the balance block while the balance is unknown', () => {
    fixture.componentInstance.balance.set(null);
    open();
    expect(host.querySelector('.balance')).toBeNull();

    fixture.componentInstance.balance.set(undefined);
    fixture.detectChanges();
    expect(host.querySelector('.balance')).toBeNull();
  });

  it('projects [footer] content into the modal footer slot', () => {
    open();

    const action = host.querySelector('.projected-action');
    expect(action).not.toBeNull();
    expect(action?.closest('[role="dialog"] footer')).not.toBeNull();
    expect(action?.closest('.tpi-modal-body')).toBeNull();
  });

  function mood(): string | null {
    return host.querySelector('app-mascot [data-mood]')?.getAttribute('data-mood') ?? null;
  }

  it('stages the mascot over a kit card that holds the item, as on the login', () => {
    open();

    const rig = host.querySelector('[role="dialog"] .rig');
    expect(rig?.querySelector('app-mascot')).not.toBeNull();
    expect(rig?.querySelector('generic-card .item h3')?.textContent).toContain('Escudo Rúnico');
    expect(mood()).toBe('idle');
  });

  it('makes the mascot react to a failed purchase request', () => {
    fixture.componentInstance.failed.set(true);
    open();

    expect(mood()).toBe('oops');
  });

  it('turns into the success step: title, check, happy mascot and no price breakdown', () => {
    fixture.componentInstance.outcome.set({
      kind: 'success',
      title: '¡Compra exitosa!',
      detail: 'Escudo Rúnico ya está en tu inventario.',
    });
    open();

    const dialog = host.querySelector('[role="dialog"]');
    expect(dialog?.querySelector('h2')?.textContent).toContain('¡Compra exitosa!');
    expect(dialog?.querySelector('generic-status-icon')?.className).toContain('tone-success');
    expect(dialog?.querySelector('.result')?.textContent).toContain('ya está en tu inventario');
    expect(mood()).toBe('happy');
    expect(dialog?.querySelector('.facts')).toBeNull();
    expect(dialog?.querySelector('.balance')).toBeNull();
  });

  it('announces the result through a live region that exists before it', () => {
    open();
    const region = host.querySelector('[aria-live="polite"]');
    expect(region?.textContent?.trim()).toBe('');

    fixture.componentInstance.outcome.set({
      kind: 'failure',
      title: 'La compra fue rechazada',
      detail: 'No te alcanzan las monedas. No se te cobró nada.',
    });
    fixture.detectChanges();

    expect(host.querySelector('[aria-live="polite"]')).toBe(region);
    expect(region?.textContent).toContain('La compra fue rechazada');
    expect(host.querySelector('generic-status-icon')?.className).toContain('tone-danger');
    expect(mood()).toBe('oops');
  });

  it('shows an uncredited charge as a warning', () => {
    fixture.componentInstance.outcome.set({
      kind: 'warning',
      title: 'No pudimos entregarte el ítem',
      detail: 'Contactá a un docente.',
    });
    open();

    expect(host.querySelector('generic-status-icon')?.className).toContain('tone-warning');
    expect(mood()).toBe('oops');
  });
});
