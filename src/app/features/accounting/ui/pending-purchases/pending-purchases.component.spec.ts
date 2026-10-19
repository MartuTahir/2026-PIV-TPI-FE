import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { PendingPurchase } from '../../data-access/accounting.models';
import { PendingPurchasesComponent } from './pending-purchases.component';

const PURCHASES: PendingPurchase[] = [
  {
    holdId: 'h-1',
    kind: 'DIRECT_PURCHASE',
    amount: 1200,
    expiresAt: new Date('2026-10-12T15:30:00Z'),
  },
  { holdId: 'h-2', kind: 'AUCTION_BID', amount: 300, expiresAt: new Date('2026-10-13T10:00:00Z') },
];

describe('PendingPurchasesComponent', () => {
  let fixture: ComponentFixture<PendingPurchasesComponent>;
  let host: HTMLElement;

  const text = (): string => (host.textContent ?? '').replace(/\s+/g, ' ');
  const set = (name: string, value: unknown): void => {
    fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
    fixture = TestBed.createComponent(PendingPurchasesComponent);
    host = fixture.nativeElement as HTMLElement;
  });

  it('lists each purchase in progress with its kind, coins and expiration', () => {
    set('purchases', PURCHASES);

    const rows = Array.from(host.querySelectorAll('.row')).map(row =>
      (row.textContent ?? '').replace(/\s+/g, ' ').trim(),
    );
    expect(rows.length).toBe(2);
    expect(rows[0]).toContain('Compra en el mercado');
    expect(rows[0]).toContain('1.200 monedas');
    expect(rows[0]).toContain('La reserva vence el');
    expect(rows[1]).toContain('Oferta en una subasta');
  });

  it('adds up the coins every purchase holds', () => {
    set('purchases', PURCHASES);

    expect(host.querySelector('.total')?.textContent).toContain('1.500 monedas reservadas');
  });

  it('says so when there is no purchase in progress', () => {
    set('purchases', []);

    expect(text()).toContain('No tenés compras en curso.');
    expect(host.querySelector('.total')).toBeNull();
  });

  it('shows a spinner while it loads', () => {
    set('loading', true);

    expect(host.querySelector('.loading[aria-busy="true"] generic-skeleton')).not.toBeNull();
    expect(host.querySelector('[role="status"]')?.textContent?.trim()).not.toBe('');
  });

  it('explains its own failure and asks to retry', () => {
    const retried: boolean[] = [];
    fixture.componentInstance.retry.subscribe(() => retried.push(true));
    set('error', { kind: 'unavailable', status: 503, requestId: 'req-3' });

    expect(text()).toContain('El servicio no está disponible');
    expect(text()).toContain('req-3');
    Array.from(host.querySelectorAll<HTMLElement>('generic-button'))
      .find(b => b.textContent?.includes('Reintentar'))
      ?.click();
    expect(retried.length).toBe(1);
  });
});
