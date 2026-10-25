import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';

import { disclosureToggle, isDisclosureOpen } from '../../../../testing/disclosure.testing';
import { provideSpanishI18n } from '../../../../core/i18n/i18n-testing';
import { snakeToCamel, transformKeys } from '../../../../core/utils/case-converter.util';
import wire from '../../testing/credits/professor-summary.json';
import type { ProfessorCreditSummary } from '../../data-access/course-ai-credit.models';
import { CourseCreditFinancialComponent } from './course-credit-financial.component';

describe('CourseCreditFinancialComponent', () => {
  it('renders credits and exact USD from the backend without adding top-ups or reconstructing charges', async () => {
    await TestBed.configureTestingModule({
      imports: [CourseCreditFinancialComponent],
      providers: [provideSpanishI18n()],
    }).compileComponents();
    const data = transformKeys(wire, snakeToCamel) as ProfessorCreditSummary;
    const fixture = TestBed.createComponent(CourseCreditFinancialComponent);
    fixture.componentRef.setInput('balance', data.financial.balance);
    fixture.componentRef.setInput('totals', data.financial.recordedTotals);
    fixture.componentRef.setInput('quality', data.financial.financialQuality);
    fixture.componentRef.setInput('aggregate', true);
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('42.000');
    const exactDisclosure = (fixture.nativeElement as HTMLElement).querySelector(
      'generic-disclosure',
    );
    expect(isDisclosureOpen(exactDisclosure)).toBe(false);
    disclosureToggle(exactDisclosure)!.click();
    fixture.detectChanges();
    expect(isDisclosureOpen(exactDisclosure)).toBe(true);
    expect(exactDisclosure?.textContent).toContain('42.000,000');
    expect(text).toContain('0,42000000 USD');
    expect(text).toContain('no garantiza');
    expect(text).not.toContain('0,06010000 USD');
    const next = {
      ...data.financial.balance,
      debt: { credits: '1', exactCredits: '0.001', usd: '0.00000001' },
      commitmentShortfall: { credits: '2', exactCredits: '0.002', usd: '0.00000002' },
    };
    fixture.componentRef.setInput('balance', next);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Deuda');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('0,00000001 USD');
  });
});
