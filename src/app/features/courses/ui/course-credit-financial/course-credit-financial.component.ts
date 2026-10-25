import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';

import { GenericCallout, GenericDisclosure, GenericStat } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import type { CreditFinancialQuality } from '../../../../shared/ai-credits/data-access/ai-credit.models';
import { CreditAmountComponent } from '../../../../shared/ai-credits/ui/credit-amount/credit-amount.component';
import {
  formatCreditDecimal,
  hasCreditValue,
} from '../../../../shared/ai-credits/data-access/ai-credit-format';
import { courseCreditUsd } from '../../data-access/course-ai-credit-context';
import type {
  ProfessorCreditBalance,
  ProfessorCreditTotals,
} from '../../data-access/course-ai-credit.models';

@Component({
  selector: 'app-course-credit-financial',
  imports: [TPipe, GenericCallout, GenericDisclosure, GenericStat, CreditAmountComponent],
  templateUrl: './course-credit-financial.component.html',
  styleUrl: './course-credit-financial.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseCreditFinancialComponent {
  readonly balance = input.required<ProfessorCreditBalance>();
  readonly totals = input.required<ProfessorCreditTotals>();
  readonly quality = input.required<CreditFinancialQuality>();
  readonly aggregate = input(false);
  readonly mode = input<'summary' | 'details' | 'full'>('full');
  readonly primaryKeys = ['consumed', 'available'] as const;
  readonly balanceKeys = ['allocated', 'consumed', 'reserved', 'available'] as const;
  readonly totalKeys = [
    'historicalConsumption',
    'settledConsumption',
    'topUps',
    'settlementAdjustments',
  ] as const;
  readonly i18n = inject(I18nPort);
  readonly hasValue = hasCreditValue;
  credits(value: string): string {
    return formatCreditDecimal(value, this.i18n.locale());
  }
  usd(value: string | null | undefined): string {
    return courseCreditUsd(value ?? null, this.i18n);
  }
}
