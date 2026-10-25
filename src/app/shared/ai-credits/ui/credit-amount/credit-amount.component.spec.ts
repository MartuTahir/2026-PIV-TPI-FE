import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CreditAmountComponent } from './credit-amount.component';

describe('CreditAmountComponent', () => {
  it('shows backend integer and exact amounts separately and ignores administrative USD', () => {
    TestBed.configureTestingModule({
      imports: [CreditAmountComponent],
      providers: [provideSpanishI18n()],
    });
    const fixture = TestBed.createComponent(CreditAmountComponent);
    fixture.componentRef.setInput('label', 'Disponible');
    fixture.componentRef.setInput('amount', {
      credits: '-1',
      exactCredits: '-0.100',
      usd: '-0.00000100',
    });
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('-1');
    expect(text).toContain('-0,100');
    expect(text).not.toMatch(/USD|US\$|0.00000100/);
    fixture.componentRef.setInput('amount', null);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Sin datos');
  });
});
