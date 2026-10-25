import type { AdminCreditAmount } from '../../../../../shared/ai-credits/data-access/ai-credit.models';

import {
  AdminCreditBalance,
  AdminCreditSummary,
  AdminCreditTotals,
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
 * @param summary account as the service answered it.
 * @returns the names of the missing fields, `balance.x` or `recordedTotals.x`.
 */
export function creditSummaryDiscrepancies(summary: AdminCreditSummary): string[] {
  const missing: string[] = [];
  for (const key of ADMIN_CREDIT_BALANCE_KEYS) {
    if (!summary.balance?.[key]) {
      missing.push(`balance.${key}`);
    }
  }
  for (const key of ADMIN_CREDIT_TOTAL_KEYS) {
    if (key !== 'settlementAdjustments' && !summary.recordedTotals?.[key]) {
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
