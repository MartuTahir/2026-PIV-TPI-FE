import { TestBed } from '@angular/core/testing';

import { describe, expect, it } from 'vitest';

import { provideFakeI18n } from '../../../../../../core/i18n/i18n-testing';

import { AdminCreditAmountComponent } from './admin-credit-amount.component';

describe('AdminCreditAmountComponent', () => {
  it.each([
    ['100.000', '100,000'],
    ['100.999', '100,999'],
    ['-0.100', '-0,100'],
    ['9007199254740993.123', '9.007.199.254.740.993,123'],
  ])('shows the authoritative exact amount %s once', (exactCredits, expected) => {
    TestBed.configureTestingModule({ providers: [provideFakeI18n()] });
    const fixture = TestBed.createComponent(AdminCreditAmountComponent);
    fixture.componentRef.setInput('label', 'Assigned');
    fixture.componentRef.setInput('amount', { credits: '100', exactCredits, usd: '0.00100000' });
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text.split(expected)).toHaveLength(2);
    expect(text).not.toContain('admin.aiConsumption.credits.amount.exact');
  });

  it('keeps an unknown amount distinct from zero', () => {
    TestBed.configureTestingModule({ providers: [provideFakeI18n()] });
    const fixture = TestBed.createComponent(AdminCreditAmountComponent);
    fixture.componentRef.setInput('label', 'Available');
    fixture.componentRef.setInput('amount', null);
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('admin.aiConsumption.credits.amount.unknown');
    expect(text).not.toContain('0,000');
  });
});
