import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import type { WalletMovement } from '../../data-access/accounting-movements';
import type { ItemLedgerEntry } from '../../data-access/item-ledger';
import { ITEM_LEDGER_ROWS, ItemLedgerComponent } from './item-ledger.component';

const PURCHASED_ITEM: ItemLedgerEntry = {
  id: 'm-1',
  kindKey: 'accounting.itemLedger.kinds.ACQUIRED',
  purchase: true,
  itemName: 'Escudo',
  art: { kind: 'shield', tier: 2 },
  amount: 1,
  unit: 'unit',
  orderId: 'o-1',
  usesLeft: 2,
  maxUses: 2,
  occurredAt: new Date('2026-10-27T10:15:00Z'),
};

const PURCHASE: WalletMovement = {
  id: 'coins-1',
  resource: 'coins',
  amount: -25,
  title: 'Compra en la tienda - Escudo',
  auction: false,
  reversal: false,
  correction: false,
  reversed: false,
  orderId: 'o-1',
  balanceAfter: 75,
  occurredAt: PURCHASED_ITEM.occurredAt,
  legs: [
    {
      id: 'items-m-1',
      resource: 'items',
      amount: 1,
      title: 'Compra - Escudo',
      auction: false,
      reversal: false,
      correction: false,
      reversed: false,
      orderId: null,
      item: PURCHASED_ITEM,
      occurredAt: PURCHASED_ITEM.occurredAt,
    },
  ],
};

describe('ItemLedgerComponent', () => {
  let fixture: ComponentFixture<ItemLedgerComponent>;
  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideFakeI18n()] });
    fixture = TestBed.createComponent(ItemLedgerComponent);
    fixture.componentRef.setInput('movements', [PURCHASE]);
    fixture.componentRef.setInput('courseId', 'c 1');
  });

  it('shows the same joined transaction information as the full movements list', async () => {
    await fixture.whenStable();
    expect(host().querySelector('.name')?.textContent).toContain('Compra en la tienda - Escudo');
    expect(host().querySelector('.ico')?.classList).toContain('purchase');
    expect(host().querySelectorAll('app-resource-amount')).toHaveLength(2);
    expect(host().querySelector('.balance')?.textContent).toContain(
      'accounting.movements.balanceAfter',
    );
  });

  it('lists the ten latest movements only; "Ver más" opens the rest', async () => {
    const many = Array.from({ length: 14 }, (_, index) => ({ ...PURCHASE, id: `m-${index}` }));
    fixture.componentRef.setInput('movements', many);
    await fixture.whenStable();
    expect(host().querySelectorAll('.row').length).toBe(ITEM_LEDGER_ROWS);
    expect(host().querySelector('.list')?.hasAttribute('tabindex')).toBe(false);
  });

  it('leads to the full list filtered by items of the course', async () => {
    await fixture.whenStable();
    const href = host().querySelector('.see-more')?.getAttribute('href');
    expect(href).toBe('/accounting/movements?course=c%201&resource=items');
  });

  it('hides "Ver más" when there is no movement to see', async () => {
    fixture.componentRef.setInput('movements', []);
    await fixture.whenStable();
    expect(host().querySelector('.empty')).not.toBeNull();
    expect(host().querySelector('.see-more')).toBeNull();
  });

  it('keeps the way back to the challenge in "Ver más"', async () => {
    fixture.componentRef.setInput('returnTo', '/o/tup/roadmap/play/c-1');
    await fixture.whenStable();
    const href = host().querySelector('.see-more')?.getAttribute('href');
    expect(href).toBe(
      '/accounting/movements?course=c%201&resource=items&returnTo=%2Fo%2Ftup%2Froadmap%2Fplay%2Fc-1',
    );
  });

  it('shows the loading state instead of the list', async () => {
    fixture.componentRef.setInput('loading', true);
    await fixture.whenStable();
    expect(host().querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(host().querySelector('.list')).toBeNull();
  });

  it('asks to retry after a failure', async () => {
    fixture.componentRef.setInput('error', true);
    await fixture.whenStable();
    const retry = vi.fn();
    fixture.componentInstance.retry.subscribe(retry);
    host().querySelector<HTMLElement>('generic-button')?.click();
    expect(retry).toHaveBeenCalledOnce();
  });

  it('says so when there are no movements', async () => {
    fixture.componentRef.setInput('movements', []);
    await fixture.whenStable();
    expect(host().querySelector('.empty')).not.toBeNull();
  });
});
