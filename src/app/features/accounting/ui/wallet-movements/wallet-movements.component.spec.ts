import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { GenericInput, GenericSelect } from '@2026-p4-fe/ui';

import type {
  BackendCoinsMovement,
  BackendLivesMovement,
} from '../../data-access/accounting-http/backend-accounting.dto';
import { toWalletMovements } from '../../data-access/accounting-movements';
import { WalletMovementsComponent } from './wallet-movements.component';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { translateEs } from '../../data-access/accounting.fixtures';

const AT = '2026-10-07T10:00:00';

const coin = (id: string, amount: number, description: string): BackendCoinsMovement => ({
  id,
  amount,
  balanceAfter: 0,
  movementType: amount >= 0 ? 'CHALLENGE_CREDIT' : 'DIRECT_PURCHASE_DEBIT',
  sourceReferenceId: null,
  description,
  createdDatetime: AT,
  reversionOfId: null,
  reversedByEntryId: null,
});

const life = (id: string, quantity: number): BackendLivesMovement => ({
  id,
  quantity,
  livesAfter: 0,
  movementType: 'CHALLENGE_DEDUCT',
  sourceReferenceId: null,
  description: null,
  createdDatetime: AT,
  reversionOfId: null,
  reversedByEntryId: null,
});

describe('WalletMovementsComponent', () => {
  let fixture: ComponentFixture<WalletMovementsComponent>;
  let host: HTMLElement;

  const show = (coins: BackendCoinsMovement[], lives: BackendLivesMovement[] = []): void => {
    fixture.componentRef.setInput('movements', toWalletMovements(coins, lives, translateEs));
    fixture.detectChanges();
  };
  const summary = (): string =>
    (host.querySelector('.summary')?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const rows = (): number => host.querySelectorAll('li.row').length;
  const emit = (
    directive: typeof GenericInput | typeof GenericSelect,
    index: number,
    value: string,
  ): void => {
    fixture.debugElement
      .queryAll(By.directive(directive))
      [index].triggerEventHandler('valueChange', value);
    fixture.detectChanges();
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideSpanishI18n()],
      imports: [WalletMovementsComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(WalletMovementsComponent);
    host = fixture.nativeElement as HTMLElement;
  });

  it('shows the period totals of coins and lives', () => {
    show([coin('a', 20, 'Quiz'), coin('b', -500, 'Poción')], [life('c', -1)]);

    expect(summary()).toContain('+20');
    expect(summary()).toContain('−500');
    expect(summary()).toContain('−1 vida');
  });

  it('writes a plain zero, not "−-0", when nothing was spent', () => {
    show([coin('a', 20, 'Quiz')]);

    expect(summary()).toContain('−0');
    expect(summary()).not.toContain('-0');
  });

  it('keeps the period totals when the list is narrowed by the name search', () => {
    show([coin('a', 20, 'Quiz'), coin('b', -500, 'Poción')]);

    emit(GenericInput, 0, 'pocion');

    expect(rows()).toBe(1);
    expect(summary()).toContain('+20');
    expect(summary()).toContain('−500');
  });

  it('keeps the period totals when the list is narrowed by resource', () => {
    show([coin('a', 20, 'Quiz'), coin('b', -500, 'Poción')], [life('c', -1)]);

    emit(GenericSelect, 0, 'lives');

    expect(rows()).toBe(1);
    expect(summary()).toContain('+20');
    expect(summary()).toContain('−500');
  });

  it('only accepts a known resource from the select', () => {
    show([coin('a', 20, 'Quiz')]);

    emit(GenericSelect, 0, 'coins');
    expect(fixture.componentInstance.resource()).toBe('coins');

    emit(GenericSelect, 0, 'gems');
    expect(fixture.componentInstance.resource()).toBe('coins');
  });

  describe('truncation notice', () => {
    it('explains that totals and list are incomplete when the movements were cut', () => {
      show([coin('a', 20, 'Quiz')]);
      fixture.componentRef.setInput('truncatedAt', 200);
      fixture.detectChanges();

      expect(host.querySelector('.notice')?.textContent).toContain('200');
    });

    it('shows nothing when nothing was cut', () => {
      show([coin('a', 20, 'Quiz')]);

      expect(host.querySelector('.notice')).toBeNull();
    });
  });
});
