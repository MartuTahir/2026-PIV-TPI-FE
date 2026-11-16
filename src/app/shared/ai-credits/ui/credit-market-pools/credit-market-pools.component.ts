import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import {
  GenericBadge,
  GenericCallout,
  GenericSectionCard,
  GenericTable,
  GenericTableCell,
  type GenericTableColumn,
  type GenericTableRow,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import type { CreditAmount } from '../../data-access/ai-credit.models';
import { formatCreditDecimal } from '../../data-access/ai-credit-format';
import type { CourseCreditFinances } from '../../data-access/credit-economy-v2.models';
import {
  type CreditMarketPoolDetail,
  creditMarketPoolStateKey,
  marketOfferReference,
} from '../../data-access/credit-market-pool.models';
import { CreditAmountComponent } from '../credit-amount/credit-amount.component';

/** One pool as the table lists it: formatted amounts, never recomputed. */
interface PoolRow extends GenericTableRow {
  id: string;
  offer: string;
  stateKey: string;
  open: boolean;
  packageCredits: string;
  available: string;
  reserved: string;
  restricted: string;
  delivered: string;
}

/**
 * Read-only position of the cohort's capacity reserved for Market B8 offers. The cohort figures
 * come from the economy position already read (`finances`): the capacity committed to Market and
 * what is free for new allocations are the values llm-service authorizes, never a subtraction made
 * here, since allocations and other commitments count too. Each pool keeps its own states apart:
 * available to sell, reserved for purchases in progress, restricted and delivered.
 *
 * Creating, restocking, closing or changing a pool belongs to Market's own flow: nothing here
 * acts on a pool, and offers are named by their Market id until their commercial name is known.
 */
@Component({
  selector: 'app-credit-market-pools',
  imports: [
    TPipe,
    GenericBadge,
    GenericCallout,
    GenericSectionCard,
    GenericTable,
    GenericTableCell,
    CreditAmountComponent,
  ],
  templateUrl: './credit-market-pools.component.html',
  styleUrl: './credit-market-pools.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CreditMarketPoolsComponent {
  private readonly i18n = inject(I18nPort);

  /** The cohort position of the credit economy V2, as the service sent it. */
  readonly finances = input.required<CourseCreditFinances>();
  /** The per-pool detail; pending while llm-service exposes no teacher read of the pools. */
  readonly detail = input<CreditMarketPoolDetail>({ kind: 'pending' });

  readonly pending = computed(() => this.detail().kind === 'pending');

  readonly rows = computed<PoolRow[]>(() => {
    const detail = this.detail();
    if (detail.kind !== 'ready') return [];
    const locale = this.i18n.locale();
    const credits = (value: string): string => formatCreditDecimal(value, locale);
    return detail.pools.map(pool => {
      const reference = marketOfferReference(pool.offerId);
      return {
        id: pool.poolId,
        offer: reference
          ? this.i18n.t('aiCredits.economy.marketPools.offer', { id: reference })
          : this.i18n.t('aiCredits.economy.marketPools.offerUnknown'),
        stateKey: creditMarketPoolStateKey(pool.state),
        open: pool.state === 'OPEN',
        packageCredits: credits(pool.packageCredits),
        available: credits(pool.available),
        reserved: credits(pool.reserved),
        restricted: credits(pool.restricted),
        delivered: credits(pool.delivered),
      };
    });
  });

  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const header = (key: string): string =>
      this.i18n.t('aiCredits.economy.marketPools.columns.' + key);
    return [
      { key: 'offer', header: header('offer') },
      { key: 'state', header: header('state') },
      { key: 'packageCredits', header: header('packageCredits'), align: 'right' },
      { key: 'available', header: header('available'), align: 'right' },
      { key: 'reserved', header: header('reserved'), align: 'right' },
      { key: 'restricted', header: header('restricted'), align: 'right' },
      { key: 'delivered', header: header('delivered'), align: 'right' },
    ];
  });

  /** A cohort figure as the credit amount component takes it: the exact string, untouched. */
  amount(key: 'total' | 'market' | 'distributable'): CreditAmount {
    const value = this.finances()[key];
    return { credits: value, exactCredits: value };
  }
}
