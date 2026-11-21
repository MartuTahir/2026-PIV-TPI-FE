import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { provideFakeI18n } from '../../../../core/i18n/i18n-testing';
import type { ItemLedgerEntry } from '../../data-access/item-ledger';
import { ITEM_LEDGER_ROWS, ItemLedgerComponent } from './item-ledger.component';

const PURCHASE: ItemLedgerEntry = {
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

describe('ItemLedgerComponent', () => {
  let fixture: ComponentFixture<ItemLedgerComponent>;
  const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideFakeI18n()] });
    fixture = TestBed.createComponent(ItemLedgerComponent);
    fixture.componentRef.setInput('entries', [PURCHASE]);
    fixture.componentRef.setInput('courseId', 'c 1');
  });

  it('lists each movement with its item and amount', async () => {
    await fixture.whenStable();
    expect(host().querySelector('.name')?.textContent).toContain('Escudo');
    expect(host().querySelector('.ico')?.classList).toContain('purchase');
    expect(host().querySelector('app-resource-amount')).not.toBeNull();
  });

  it('lists the ten latest movements only, so the card never scrolls nor grows', async () => {
    const many = Array.from({ length: 14 }, (_, index) => ({ ...PURCHASE, id: `m-${index}` }));
    fixture.componentRef.setInput('entries', many);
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
    fixture.componentRef.setInput('entries', []);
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

  it('leaves out the amount of a type it does not know', async () => {
    fixture.componentRef.setInput('entries', [{ ...PURCHASE, purchase: false, amount: null }]);
    await fixture.whenStable();
    expect(host().querySelector('.name')).not.toBeNull();
    expect(host().querySelector('app-resource-amount')).toBeNull();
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
    fixture.componentRef.setInput('entries', []);
    await fixture.whenStable();
    expect(host().querySelector('.empty')).not.toBeNull();
  });
});
