import type { AdminCreditAmount } from '../../../../../shared/ai-credits/data-access/ai-credit.models';
import { hasCreditValue } from '../../../../../shared/ai-credits/data-access/ai-credit-format';

import {
  AdminCreditBalance,
  AdminCreditTotals,
  CourseCreditFinance,
} from './admin-ai-credit.models';
import { formatUsd } from './decimal-usd';

/** Fields of the balance, in the order the screen shows them. */
export const ADMIN_CREDIT_BALANCE_KEYS: readonly (keyof AdminCreditBalance)[] = [
  'available',
  'allocated',
  'consumed',
  'reserved',
  'debt',
  'commitmentShortfall',
];

/** Fields of the recorded totals, in the order the screen shows them. */
export const ADMIN_CREDIT_TOTAL_KEYS: readonly (keyof AdminCreditTotals)[] = [
  'settledConsumption',
  'historicalConsumption',
  'topUps',
  'settlementAdjustments',
];

/**
 * Financial amounts the contract requires but the answer brought as null. The screen shows them
 * as missing and warns about it: a null amount is a contract discrepancy, never a zero.
 * `settlementAdjustments` is nullable by contract, so it is never one.
 *
 * @param finance money side of the course as the service answered it.
 * @returns the names of the missing fields, `balance.x` or `recordedTotals.x`.
 */
export function creditFinanceDiscrepancies(finance: CourseCreditFinance): string[] {
  const missing: string[] = [];
  for (const key of ADMIN_CREDIT_BALANCE_KEYS) {
    if (!finance.balance?.[key]) {
      missing.push(`balance.${key}`);
    }
  }
  for (const key of ADMIN_CREDIT_TOTAL_KEYS) {
    if (key !== 'settlementAdjustments' && !finance.recordedTotals?.[key]) {
      missing.push(`recordedTotals.${key}`);
    }
  }
  return missing;
}

/**
 * USD of an amount as the AI consumption screens write it: every decimal the service sent.
 *
 * @param amount amount, or null when unknown.
 * @param locale active locale.
 * @param unknown text for an unknown amount.
 * @returns the text to show.
 */
export function creditUsdText(
  amount: Pick<AdminCreditAmount, 'usd'> | string | null | undefined,
  locale: string,
  unknown: string,
): string {
  const usd = typeof amount === 'string' ? amount : amount?.usd;
  return usd ? formatUsd(usd, locale) : unknown;
}

/**
 * Whether every amount of the balance is exactly zero, in credits and in USD. Only then can the
 * screen fold them; any nonzero digit keeps them in sight.
 *
 * @param balance balance as the service sent it.
 * @returns true when nothing differs from zero.
 */
export function creditBalanceIsZero(balance: AdminCreditBalance): boolean {
  return ADMIN_CREDIT_BALANCE_KEYS.every(key => {
    const amount = balance[key];
    return !!amount && !hasCreditValue(amount.exactCredits) && !hasCreditValue(amount.usd);
  });
}
