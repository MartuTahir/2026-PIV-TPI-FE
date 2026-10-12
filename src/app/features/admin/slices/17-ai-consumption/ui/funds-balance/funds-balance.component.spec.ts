import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { GenericStat } from '@2026-p4-fe/ui';

import { provideSpanishI18n } from '../../../../../../core/i18n/i18n-testing';

import { FundsBalance } from '../../data-access/ai-consumption.models';
import { FundsBalanceComponent } from './funds-balance.component';

const BALANCE: FundsBalance = {
  fundedUsd: '100.0000',
  consumedUsd: '62.2500',
  remainingUsd: '37.7500',
};

describe('FundsBalanceComponent', () => {
  let fixture: ComponentFixture<FundsBalanceComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [FundsBalanceComponent],
      providers: [provideSpanishI18n()],
    });
    fixture = TestBed.createComponent(FundsBalanceComponent);
  });

  function render(balance: FundsBalance = BALANCE): void {
    fixture.componentRef.setInput('balance', balance);
    fixture.detectChanges();
  }

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const stats = (): GenericStat[] =>
    fixture.debugElement
      .queryAll(By.directive(GenericStat))
      .map(node => node.componentInstance as GenericStat);
  const valueOf = (label: string): string | number | undefined =>
    stats()
      .find(stat => stat.label() === label)
      ?.value();

  it('shows what was funded, what was consumed and what remains', () => {
    // GIVEN the total balance of the providers with usage
    // WHEN
    render();

    // THEN
    expect(stats().length).toBe(3);
    expect(valueOf('Aportado')).toBe('US$ 100,00');
    expect(valueOf('Consumido')).toBe('US$ 62,25');
    expect(valueOf('Restante')).toBe('US$ 37,75');
  });

  it('titles the block and explains where the numbers come from', () => {
    // GIVEN
    // WHEN
    render();

    // THEN
    expect(element().textContent).toContain('Saldo total de proveedores');
    expect(element().textContent).toContain('Suma de los proveedores con uso');
  });

  it('keeps the sign of a negative remaining amount, which a provider can reach', () => {
    // GIVEN a balance that was overspent
    // WHEN
    render({ fundedUsd: '10.0000', consumedUsd: '12.5000', remainingUsd: '-2.5000' });

    // THEN
    expect(valueOf('Restante')).toBe('-US$ 2,50');
  });
});
