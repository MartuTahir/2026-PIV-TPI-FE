import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericPagination,
  GenericSectionCard,
  GenericSkeleton,
  GenericTable,
  GenericTableCell,
  type GenericTableColumn,
  type GenericTableRow,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { PAGE_SIZE_OPTIONS } from '../../../../core/pagination';
import type { CreditAmount } from '../../data-access/ai-credit.models';
import { formatCreditDecimal } from '../../data-access/ai-credit-format';
import type { CourseCreditFinances } from '../../data-access/credit-economy-v2.models';
import {
  type CreditMarketPoolDetail,
  creditMarketPoolKindKey,
  creditMarketPoolStateKey,
  marketOfferReference,
} from '../../data-access/credit-market-pool.models';
import { CreditAmountComponent } from '../credit-amount/credit-amount.component';

/** One pool as the table lists it: formatted figures, never recomputed. */
interface PoolRow extends GenericTableRow {
  id: string;
  offer: string;
  kindKey: string;
  stateKey: string;
  open: boolean;
  packageCredits: string;
  packagesAvailable: string;
  available: string;
  reserved: string;
  restricted: string;
  delivered: string;
  replenishableKey: string;
}

/** A page of the pools the host is asked to read: the first pool and how many per page. */
export interface CreditMarketPoolsPage {
  offset: number;
  limit: number;
}

/**
 * Read-only position of the cohort's capacity reserved for Market B8 offers. The cohort figures
 * come from the economy position already read (`finances`): the capacity committed to Market and
 * what is free for new allocations are the values llm-service authorizes, never a subtraction made
 * here, since allocations and other commitments count too. Each pool keeps its own states apart:
 * available to sell, reserved for purchases in progress, restricted and delivered history.
 *
 * Creating, restocking, closing or changing a pool belongs to Market's own flow: nothing here
 * acts on a pool. Whether a pool admits a restock is only told, as llm-service says it. Offers are
 * named by their Market id until their commercial name is integrated.
 */
@Component({
  selector: 'app-credit-market-pools',
  imports: [
    TPipe,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericPagination,
    GenericSectionCard,
    GenericSkeleton,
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
  /** Read the pools again after a failure that may pass. */
  readonly retry = output<void>();
  /** Read another page of the pools. */
  readonly pageChange = output<CreditMarketPoolsPage>();

  protected readonly pageSizeOptions = PAGE_SIZE_OPTIONS.list;

  /** The ready page, or null in every other state. */
  readonly page = computed(() => {
    const detail = this.detail();
    return detail.kind === 'ready' ? detail : null;
  });
  readonly pageIndex = computed(() => {
    const page = this.page();
    return page && page.limit > 0 ? Math.floor(page.offset / page.limit) : 0;
  });

  readonly rows = computed<PoolRow[]>(() => {
    const page = this.page();
    if (!page) return [];
    const locale = this.i18n.locale();
    const credits = (value: string): string => formatCreditDecimal(value, locale);
    return page.pools.map(pool => {
      const reference = marketOfferReference(pool.offerId);
      return {
        id: pool.poolId,
        offer: reference
          ? this.i18n.t('aiCredits.economy.marketPools.offer', { id: reference })
          : this.i18n.t('aiCredits.economy.marketPools.offerUnknown'),
        kindKey: creditMarketPoolKindKey(pool.kind),
        stateKey: creditMarketPoolStateKey(pool.state),
        open: pool.state === 'OPEN',
        packageCredits:
          pool.packageCredits === null
            ? this.i18n.t('aiCredits.economy.marketPools.noPackage')
            : credits(pool.packageCredits),
        packagesAvailable: credits(pool.packagesAvailable),
        available: credits(pool.available),
        reserved: credits(pool.reserved),
        restricted: credits(pool.restricted),
        delivered: credits(pool.delivered),
        replenishableKey: pool.replenishable
          ? 'aiCredits.economy.marketPools.replenishable.yes'
          : 'aiCredits.economy.marketPools.replenishable.no',
      };
    });
  });

  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const header = (key: string): string =>
      this.i18n.t('aiCredits.economy.marketPools.columns.' + key);
    const number = (key: string): GenericTableColumn => ({
      key,
      header: header(key),
      align: 'right',
    });
    return [
      { key: 'offer', header: header('offer') },
      { key: 'kind', header: header('kind'), priority: 'secondary' },
      { key: 'state', header: header('state') },
      number('packageCredits'),
      number('packagesAvailable'),
      number('available'),
      number('reserved'),
      number('restricted'),
      number('delivered'),
      { key: 'replenishable', header: header('replenishable'), priority: 'secondary' },
    ];
  });

  /** A cohort figure as the credit amount component takes it: the exact string, untouched. */
  amount(key: 'total' | 'market' | 'distributable'): CreditAmount {
    const value = this.finances()[key];
    return { credits: value, exactCredits: value };
  }

  /** Asks the host for another page; a new page size starts at the first pool. */
  goTo(index: number, limit: number): void {
    this.pageChange.emit({ offset: Math.max(0, index) * limit, limit });
  }
}
