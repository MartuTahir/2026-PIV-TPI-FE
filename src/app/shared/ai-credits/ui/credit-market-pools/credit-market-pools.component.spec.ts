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
import { CreditMarketPoolsComponent } from './credit-market-pools.component';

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
  state: 'OPEN',
  packageCredits: '5000',
  available: '20000.000',
  reserved: '5000.000',
  restricted: '0.000',
  delivered: '15000.000',
};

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

  it('says the per-pool detail is pending while llm-service exposes no read of the pools', () => {
    const host = show();
    expect(fixture.componentInstance.pending()).toBe(true);
    expect(host.textContent).toContain('El detalle de cada cupo todavía no está disponible');
    expect(host.querySelector('generic-table')).toBeNull();
  });

  it('lists each pool by its offer id with its states kept apart, and offers no action', () => {
    const host = show({
      kind: 'ready',
      pools: [POOL, { ...POOL, poolId: 'closing-pool', offerId: '7', state: 'CLOSING' }],
    });
    const rows = fixture.componentInstance.rows();
    expect(rows).toEqual([
      expect.objectContaining({
        id: POOL.poolId,
        offer: 'Oferta #42',
        open: true,
        // Exact decimals as the service sent them, like the other V2 tables: never rounded.
        packageCredits: '5.000',
        available: '20.000,000',
        reserved: '5.000,000',
        restricted: '0,000',
        delivered: '15.000,000',
      }),
      expect.objectContaining({ offer: 'Oferta #7', open: false }),
    ]);
    const text = host.textContent ?? '';
    expect(text).toContain('Disponible');
    expect(text).toContain('Reservado');
    expect(text).toContain('Restringido');
    expect(text).toContain('Entregado');
    expect(text).toContain('Cerrándose');
    // Creating, restocking or closing a pool is Market's flow: no button acts on a pool.
    expect(host.querySelectorAll('generic-button')).toHaveLength(0);
  });

  it('says the cohort has no pools when the read answers none', () => {
    const host = show({ kind: 'ready', pools: [] });
    expect(host.textContent).toContain('La cohorte no tiene cupos de Mercado');
  });

  it('never invents an offer name nor a state label', () => {
    expect(marketOfferReference(' 42 ')).toBe('42');
    show({ kind: 'ready', pools: [{ ...POOL, offerId: ' ' }] });
    expect(fixture.componentInstance.rows()[0].offer).toBe('Oferta sin referencia');
    expect(creditMarketPoolStateKey('OPEN')).toBe('aiCredits.economy.marketPools.state.OPEN');
    expect(creditMarketPoolStateKey('PAUSED')).toBe('aiCredits.economy.marketPools.state.unknown');
  });
});
