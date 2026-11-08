import { describe, expect, it } from 'vitest';
import type {
  AdminCreditAmount,
  CreditFinancialQuality,
} from '../../../../../shared/ai-credits/data-access/ai-credit.models';
import {
  ADMIN_CREDIT_BALANCE_KEYS,
  creditBalanceIsZero,
  creditFinanceDiscrepancies,
  creditUsdText,
} from './admin-ai-credit-format';
import { AdminCreditBalance, CourseCreditFinance } from './admin-ai-credit.models';

describe('admin-ai-credit-format', () => {
  const zeroAmount: AdminCreditAmount = {
    credits: '0',
    exactCredits: '0.000000',
    usd: '0.0000',
  };

  const nonZeroAmount: AdminCreditAmount = {
    credits: '10',
    exactCredits: '10.500000',
    usd: '10.5000',
  };

  const mockTotals = {
    historicalConsumption: zeroAmount,
    settledConsumption: zeroAmount,
    topUps: zeroAmount,
    settlementAdjustments: null,
  };

  const mockQuality: CreditFinancialQuality = {
    hasEstimatedSettlements: false,
    hasPartialSettlements: false,
    pendingAttempts: 0,
    adjustmentBreakdownAvailable: true,
    historicalCoverage: 'FULL',
  };

  it('ADMIN_CREDIT_BALANCE_KEYS_containsExpectedKeys', () => {
    expect(ADMIN_CREDIT_BALANCE_KEYS).toEqual([
      'available',
      'allocated',
      'consumed',
      'reserved',
      'debt',
    ]);
  });

  describe('creditFinanceDiscrepancies', () => {
    it('whenAllRequiredKeysPresent_returnsEmptyArray', () => {
      // GIVEN
      const finance: CourseCreditFinance = {
        studentAccounts: 20,
        balance: {
          available: zeroAmount,
          allocated: zeroAmount,
          consumed: zeroAmount,
          reserved: zeroAmount,
          debt: zeroAmount,
          commitmentShortfall: zeroAmount,
        },
        recordedTotals: mockTotals,
        financialQuality: mockQuality,
      };

      // WHEN
      const discrepancies = creditFinanceDiscrepancies(finance);

      // THEN
      expect(discrepancies).toEqual([]);
    });

    it('whenSomeRequiredKeysAreMissingOrNull_returnsDiscrepancyList', () => {
      // GIVEN
      const finance: CourseCreditFinance = {
        studentAccounts: 20,
        balance: {
          available: zeroAmount,
          allocated: null as unknown as AdminCreditAmount,
          consumed: zeroAmount,
          reserved: null as unknown as AdminCreditAmount,
          debt: zeroAmount,
          commitmentShortfall: zeroAmount,
        },
        recordedTotals: mockTotals,
        financialQuality: mockQuality,
      };

      // WHEN
      const discrepancies = creditFinanceDiscrepancies(finance);

      // THEN
      expect(discrepancies).toEqual(['balance.allocated', 'balance.reserved']);
    });
  });

  describe('creditUsdText', () => {
    it('whenAmountHasUsdString_formatsWithLocale', () => {
      // GIVEN & WHEN
      const formatted = creditUsdText({ usd: '12.5000' }, 'en-US', 'N/A');

      // THEN
      expect(formatted).toContain('12.50');
    });

    it('whenAmountIsRawString_formatsWithLocale', () => {
      // GIVEN & WHEN
      const formatted = creditUsdText('25.0000', 'en-US', 'N/A');

      // THEN
      expect(formatted).toContain('25');
    });

    it('whenAmountIsNullOrMissing_returnsFallback', () => {
      // GIVEN & WHEN
      const nullResult = creditUsdText(null, 'en-US', 'N/A');
      const undefinedResult = creditUsdText(undefined, 'en-US', 'N/A');
      const emptyResult = creditUsdText({ usd: '' }, 'en-US', 'N/A');

      // THEN
      expect(nullResult).toBe('N/A');
      expect(undefinedResult).toBe('N/A');
      expect(emptyResult).toBe('N/A');
    });
  });

  describe('creditBalanceIsZero', () => {
    it('whenAllKeysAreZero_returnsTrue', () => {
      // GIVEN
      const balance: AdminCreditBalance = {
        available: zeroAmount,
        allocated: zeroAmount,
        consumed: zeroAmount,
        reserved: zeroAmount,
        debt: zeroAmount,
        commitmentShortfall: zeroAmount,
      };

      // WHEN & THEN
      expect(creditBalanceIsZero(balance)).toBe(true);
    });

    it('whenAnyKeyHasNonZeroCreditsOrUsd_returnsFalse', () => {
      // GIVEN
      const balance: AdminCreditBalance = {
        available: zeroAmount,
        allocated: nonZeroAmount,
        consumed: zeroAmount,
        reserved: zeroAmount,
        debt: zeroAmount,
        commitmentShortfall: zeroAmount,
      };

      // WHEN & THEN
      expect(creditBalanceIsZero(balance)).toBe(false);
    });
  });
});
