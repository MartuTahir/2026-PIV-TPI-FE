import { ComponentFixture, TestBed } from '@angular/core/testing';

import {
  AccountingSkeletonComponent,
  type AccountingSkeletonView,
} from './accounting-skeleton.component';

describe('AccountingSkeletonComponent', () => {
  let fixture: ComponentFixture<AccountingSkeletonComponent>;
  let host: HTMLElement;

  const show = (view: AccountingSkeletonView): void => {
    fixture.componentRef.setInput('view', view);
    fixture.detectChanges();
  };

  beforeEach(() => {
    fixture = TestBed.createComponent(AccountingSkeletonComponent);
    fixture.componentRef.setInput('label', 'Cargando tu economía...');
    host = fixture.nativeElement as HTMLElement;
  });

  it('announces the loading once, as a busy status', () => {
    show('wallet');

    const status = host.querySelector('[role="status"]');
    expect(status?.getAttribute('aria-busy')).toBe('true');
    expect(status?.getAttribute('aria-label')).toBe('Cargando tu economía...');
  });

  it('draws the cards of the wallet: the coins, the three resources and the three lists', () => {
    show('wallet');

    expect(host.querySelector('.hero')).not.toBeNull();
    expect(host.querySelectorAll('.stats generic-card').length).toBe(3);
    expect(host.querySelectorAll('.cards generic-card').length).toBe(3);
  });

  it('draws the available items beside the backpack and its slots', () => {
    show('inventory');

    expect(host.querySelectorAll('.inventory > generic-card').length).toBe(2);
    expect(host.querySelectorAll('.slots generic-skeleton').length).toBe(15);
    expect(host.querySelector('.wallet')).toBeNull();
  });

  it('draws the rows of the full list of movements', () => {
    show('movements');

    expect(host.querySelectorAll('.row').length).toBe(6);
  });
});
