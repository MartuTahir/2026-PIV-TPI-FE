import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';

import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { CreditAvailability } from '../../data-access/ai-credit.models';
import { CreditAvailabilityComponent } from './credit-availability.component';

describe('CreditAvailabilityComponent', () => {
  it.each<CreditAvailability['status']>([
    'NOT_ENFORCED',
    'INITIALIZATION_REQUIRED',
    'PENDING_COURSE_POOL',
    'INSUFFICIENT_BUDGET',
    'CHECK_ON_REQUEST',
  ])('explains %s without inferring access from the integer balance', status => {
    TestBed.configureTestingModule({
      imports: [CreditAvailabilityComponent],
      providers: [provideSpanishI18n()],
    });
    const fixture = TestBed.createComponent(CreditAvailabilityComponent);
    fixture.componentRef.setInput('availability', {
      scope: 'SYSTEM_PAID_ASSISTANCE',
      budgetMode: 'ENFORCE',
      initializationStatus: 'READY',
      status,
    });
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).not.toContain('aiCredits.');
    expect(text).not.toContain(status);
    if (status === 'CHECK_ON_REQUEST') expect(text).toContain('no garantiza');
  });
});
