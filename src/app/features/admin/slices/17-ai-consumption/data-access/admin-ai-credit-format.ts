import type { AdminCreditAmount } from '../../../../../shared/ai-credits/data-access/ai-credit.models';
import { hasCreditValue } from '../../../../../shared/ai-credits/data-access/ai-credit-format';

import { CourseCreditCosts } from './admin-ai-credit.models';
import { formatUsd } from './decimal-usd';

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
 * Whether a physical cost has no priced part at all: the service could not price some attempt
 * (`costUsd` null) and what it did price adds up to nothing. Then the known part is not a cost of
 * zero, so the screen names it as unpriced instead of writing `US$ 0,00`.
 *
 * @param costs costs of a group of attempts as the service sent them.
 * @returns true when there is no amount to show.
 */
export function costIsUnpriced(costs: CourseCreditCosts): boolean {
  return costs.costUsd === null && !hasCreditValue(costs.knownCostUsd);
}
