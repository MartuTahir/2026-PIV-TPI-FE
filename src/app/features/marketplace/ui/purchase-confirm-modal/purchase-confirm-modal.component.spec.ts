import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MarketplaceOffer } from '../../data-access/marketplace.models';
import { PurchaseConfirmModalComponent } from './purchase-confirm-modal.component';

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
  imports: [PurchaseConfirmModalComponent],
  template: `
    <app-purchase-confirm-modal
      [offer]="offer()"
      [balance]="balance()"
      [failed]="failed()"
      [processing]="processing()"
      [success]="success()"
      [(open)]="isOpen"
      (successAnimationDone)="animationDone = animationDone + 1"
    >
      @if (!success()) {
        <button footer type="button" class="projected-action">Acción</button>
      }
    </app-purchase-confirm-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class ModalHostComponent {
  readonly offer = signal<MarketplaceOffer>(OFFER);
  readonly balance = signal<number | null | undefined>(1240);
  readonly isOpen = signal(false);
  readonly failed = signal(false);
  readonly processing = signal(false);
  readonly success = signal<{ name: string } | null>(null);
  animationDone = 0;
}

describe('PurchaseConfirmModalComponent', () => {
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

  it('renders the offer it confirms when open', () => {
    open();

    expect(host.querySelector('[role="dialog"]')?.textContent).toContain('Escudo Rúnico');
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

  it('leaves the effect and the stock to the card and the detail page', () => {
    setOffer({ totalStock: 10 });

    const dialog = host.querySelector('[role="dialog"]');
    const terms = Array.from(host.querySelectorAll('dt')).map(dt => dt.textContent?.trim());
    expect(terms).not.toContain('Efecto');
    expect(terms).not.toContain('Disponibles');
    const text = dialog?.textContent?.replace(/\s+/g, ' ');
    expect(text).not.toContain('Absorbe 2 golpes');
    expect(text).not.toContain('3 de 10');

    setOffer({ limitedStock: false, availableStock: null });
    expect(host.querySelector('[role="dialog"]')?.textContent).not.toContain('Sin límite');
  });

  it('omits the validity row without a publication expiry', () => {
    open();

    expect(host.querySelector('[role="dialog"]')).not.toBeNull();
    expect(host.querySelector('.facts')).toBeNull();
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

  describe('processing step', () => {
    it('shows the processing text in place of the item and the details', () => {
      fixture.componentInstance.processing.set(true);
      setOffer({ publicationExpiresAt: '2026-11-30T23:59:59Z' });

      const dialog = host.querySelector('[role="dialog"]');
      const result = dialog?.querySelector('.rig generic-card .result');
      expect(result?.getAttribute('role')).toBe('status');
      expect(result?.textContent).toContain('Escudo Rúnico');
      expect(result?.textContent).toContain('Procesando la compra');
      expect(dialog?.querySelector('.item')).toBeNull();
      expect(dialog?.querySelector('.facts')).toBeNull();
      expect(dialog?.querySelector('.balance')).toBeNull();
    });

    it('makes the mascot think', () => {
      fixture.componentInstance.processing.set(true);
      open();

      expect(mood()).toBe('thinking');
    });

    it('shows the item, the details and an idle mascot when it is not processing', () => {
      setOffer({ publicationExpiresAt: '2026-11-30T23:59:59Z' });

      const dialog = host.querySelector('[role="dialog"]');
      expect(dialog?.querySelector('.item')).not.toBeNull();
      expect(dialog?.querySelector('.facts')).not.toBeNull();
      expect(dialog?.textContent).not.toContain('Procesando la compra');
      expect(mood()).toBe('idle');
    });
  });

  describe('success step', () => {
    beforeEach(() => {
      fixture.componentInstance.success.set({ name: 'Escudo Rúnico' });
      open();
    });

    it('is titled "¡Compra exitosa!" and says where the item went', () => {
      const dialog = host.querySelector('[role="dialog"]');
      expect(dialog?.querySelector('h2')?.textContent).toContain('¡Compra exitosa!');
      const result = dialog?.querySelector('.rig generic-card .result');
      expect(result?.querySelector('svg.check')?.getAttribute('aria-hidden')).toBe('true');
      expect(result?.querySelector('h3')?.textContent).toContain('Escudo Rúnico');
      expect(result?.textContent).toContain('Escudo Rúnico ya está en tu inventario.');
      expect(mood()).toBe('happy');
    });

    it('announces the success politely, since the page closes the dialog by itself', () => {
      const result = host.querySelector('[role="dialog"] .result');
      expect(result?.getAttribute('role')).toBe('status');
      expect(result?.getAttribute('aria-live')).toBe('polite');
    });

    it('leaves out the confirmation details and has no footer action', () => {
      const dialog = host.querySelector('[role="dialog"]');
      expect(dialog?.querySelector('.item')).toBeNull();
      expect(dialog?.querySelector('.balance')).toBeNull();
      expect(dialog?.querySelector('footer button')).toBeNull();
      expect(dialog?.textContent).not.toContain('Listo');
    });

    it('says the check is done when its own hold animation ends, not when the ring or tick do', () => {
      const check = host.querySelector<SVGElement>('[role="dialog"] .result svg.check');
      check
        ?.querySelector('.check-tick')
        ?.dispatchEvent(new Event('animationend', { bubbles: true }));
      expect(fixture.componentInstance.animationDone).toBe(0);

      check?.dispatchEvent(new Event('animationend', { bubbles: true }));
      expect(fixture.componentInstance.animationDone).toBe(1);
    });

    it('can still be closed early with the X', () => {
      host.querySelector<HTMLButtonElement>('[role="dialog"] header button')?.click();
      fixture.detectChanges();

      expect(fixture.componentInstance.isOpen()).toBe(false);
    });
  });
});
