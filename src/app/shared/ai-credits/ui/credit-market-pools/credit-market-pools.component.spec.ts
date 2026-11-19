import { type ComponentFixture, TestBed } from '@angular/core/testing';

import { describe, expect, it } from 'vitest';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import type { CourseCreditFinances } from '../../data-access/credit-economy-v2.models';
import {
  type CreditMarketPoolDetail,
  type CreditMarketPoolRow,
  creditMarketPoolStateKey,
  marketOfferReference,
} from '../../data-access/credit-market-pool.models';
import {
  type CreditMarketPoolsPage,
  CreditMarketPoolsComponent,
} from './credit-market-pools.component';

/** A cohort position after the global camelCase interceptor; `market` and `distributable` differ on purpose. */
const FINANCES: CourseCreditFinances = {
  total: '100000.000',
  institutional: '20000.000',
  teacher: '80000.000',
  assigned: '30000.000',
  market: '40000.000',
  frozen: '5000.000',
  distributable: '25000.000',
};

const POOL: CreditMarketPoolRow = {
  poolId: '11111111-2222-4333-8444-555555555555',
  offerId: '42',
  kind: 'DIRECT',
  state: 'OPEN',
  packageCredits: '5000',
  packagesAvailable: '4',
  available: '20000',
  reserved: '5000',
  restricted: '0',
  delivered: '15000',
  allocated: '25000',
  version: 3,
  replenishable: true,
};

/** A ready page with the given pools. */
function ready(
  pools: CreditMarketPoolRow[],
  page: Partial<{ total: number; offset: number; limit: number }> = {},
): CreditMarketPoolDetail {
  return { kind: 'ready', pools, total: pools.length, offset: 0, limit: 10, ...page };
}

describe('CreditMarketPoolsComponent', () => {
  let fixture: ComponentFixture<CreditMarketPoolsComponent>;

  function show(detail?: CreditMarketPoolDetail): HTMLElement {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [CreditMarketPoolsComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(CreditMarketPoolsComponent);
    fixture.componentRef.setInput('finances', FINANCES);
    if (detail) fixture.componentRef.setInput('detail', detail);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the cohort figures llm-service authorizes, without subtracting the pools', () => {
    const host = show();
    const text = host.textContent ?? '';
    expect(text).toContain('Cupos reservados para Mercado');
    expect(text).toContain('Bolsa total de la cohorte');
    expect(text).toContain('100.000');
    expect(text).toContain('Comprometido en cupos de Mercado');
    expect(text).toContain('40.000');
    // Free is the authorized value (25.000), never total minus Market (60.000).
    expect(text).toContain('Libre para nuevas asignaciones');
    expect(text).toContain('25.000');
    expect(text).not.toContain('60.000');
  });

  it('says the per-pool detail is pending while the read is not available here', () => {
    const host = show();
    expect(host.textContent).toContain('El detalle de cada cupo todavía no está disponible');
    expect(host.querySelector('generic-table')).toBeNull();
  });

  it('lists each pool by its offer id with its states kept apart, and offers no action', () => {
    const host = show(
      ready([
        POOL,
        {
          ...POOL,
          poolId: 'auction-pool',
          offerId: '7',
          kind: 'AUCTION',
          state: 'CLOSING',
          packageCredits: null,
          replenishable: false,
        },
      ]),
    );
    expect(fixture.componentInstance.rows()).toEqual([
      expect.objectContaining({
        id: POOL.poolId,
        offer: 'Oferta #42',
        kindKey: 'aiCredits.economy.marketPools.kind.DIRECT',
        open: true,
        packageCredits: '5.000',
        packagesAvailable: '4',
        available: '20.000',
        reserved: '5.000',
        restricted: '0',
        delivered: '15.000',
        replenishableKey: 'aiCredits.economy.marketPools.replenishable.yes',
      }),
      expect.objectContaining({
        offer: 'Oferta #7',
        open: false,
        packageCredits: 'Sin paquete',
        replenishableKey: 'aiCredits.economy.marketPools.replenishable.no',
      }),
    ]);
    const text = host.textContent ?? '';
    for (const label of [
      'Venta directa',
      'Subasta',
      'Cerrándose',
      'Paquetes disponibles',
      'Disponible',
      'Reservado',
      'Restringido',
      'Entregado',
      'Admite reposición',
    ])
      expect(text).toContain(label);
    // Creating, restocking or closing a pool is Market's flow: no button acts on a pool.
    expect(host.querySelectorAll('generic-button')).toHaveLength(0);
  });

  it('says the cohort has no pools when the read answers none', () => {
    const host = show(ready([]));
    expect(host.textContent).toContain('La cohorte no tiene cupos de Mercado');
  });

  it('pages the pools on the server: asks the host for another page and resets on a new size', () => {
    const host = show(ready([POOL], { total: 25, offset: 10, limit: 10 }));
    expect(fixture.componentInstance.pageIndex()).toBe(1);
    expect(host.querySelector('generic-pagination')).not.toBeNull();
    const asked: CreditMarketPoolsPage[] = [];
    fixture.componentInstance.pageChange.subscribe(page => asked.push(page));
    fixture.componentInstance.goTo(2, 10);
    fixture.componentInstance.goTo(0, 20);
    expect(asked).toEqual([
      { offset: 20, limit: 10 },
      { offset: 0, limit: 20 },
    ]);
    // A single page shows no pager.
    expect(show(ready([POOL])).querySelector('generic-pagination')).toBeNull();
    // Past the first page the pager stays, so a page left out of range can always go back.
    expect(
      show(ready([], { total: 3, offset: 10, limit: 10 })).querySelector('generic-pagination'),
    ).not.toBeNull();
  });

  it('tells a denial, a lost session and a failure, with a retry only for the failure', () => {
    let host = show({ kind: 'forbidden' });
    expect(host.textContent).toContain('no puede ver los cupos');
    expect(host.querySelector('generic-button')).toBeNull();
    host = show({ kind: 'unauthenticated' });
    expect(host.textContent).toContain('Tu sesión venció');
    host = show({ kind: 'failed' });
    expect(host.textContent).toContain('No pudimos leer los cupos de Mercado');
    let retried = 0;
    fixture.componentInstance.retry.subscribe(() => retried++);
    host.querySelector<HTMLButtonElement>('generic-button button')?.click();
    expect(retried).toBe(1);
    // The cohort figures stay in every state.
    expect(host.textContent).toContain('Comprometido en cupos de Mercado');
  });

  it('never invents an offer name nor a state label', () => {
    expect(marketOfferReference(' 42 ')).toBe('42');
    show(ready([{ ...POOL, offerId: ' ' }]));
    expect(fixture.componentInstance.rows()[0].offer).toBe('Oferta sin referencia');
    expect(creditMarketPoolStateKey('OPEN')).toBe('aiCredits.economy.marketPools.state.OPEN');
    expect(creditMarketPoolStateKey('PAUSED')).toBe('aiCredits.economy.marketPools.state.unknown');
  });
});
