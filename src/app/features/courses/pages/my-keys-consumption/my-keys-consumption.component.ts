import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { GenericButton, GenericCallout, GenericSkeleton } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { AiConsumptionService } from '../../../admin/slices/17-ai-consumption/data-access/ai-consumption.service';
import {
  compareUsd,
  formatUsd,
} from '../../../admin/slices/17-ai-consumption/data-access/decimal-usd';

/** Shown instead of a balance for a key whose balance was never loaded. */
const NO_FIGURE = '—';

/** One personal key of the teacher with what it spent, ready to show. */
export interface MyKeyConsumptionRow {
  readonly id: string;
  readonly name: string;
  readonly provider: string;
  readonly spent: string;
  readonly remaining: string;
  /** The key has no balance left, so the provider will refuse its calls. */
  readonly depleted: boolean;
}

/**
 * "Mi consumo con mis keys": what each personal key of the teacher spent this month, in any course
 * and function where it was turned on, and its approximate balance. Only the owner sees it; the
 * section stays out of the way while the teacher has no key.
 */
@Component({
  selector: 'app-my-keys-consumption',
  imports: [GenericButton, GenericCallout, GenericSkeleton, TPipe],
  templateUrl: './my-keys-consumption.component.html',
  styleUrl: './my-keys-consumption.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MyKeysConsumptionComponent {
  private readonly i18n = inject(I18nPort);

  readonly funds = inject(AiConsumptionService).myCredentialsResource();

  /** The service has no data for this teacher (404): nothing to show, not an error. */
  readonly empty = computed(() => {
    const error: unknown = this.funds.error();
    return error instanceof HttpErrorResponse && error.status === 404;
  });

  readonly rows = computed<MyKeyConsumptionRow[]>(() => {
    const locale = this.i18n.locale();
    // A resource in error throws on value(), and the 404 still reaches this list.
    const items = this.funds.error() ? [] : (this.funds.value()?.items ?? []);
    return items.map(item => {
      const funded = compareUsd(item.fundedUsd, '0') > 0;
      return {
        id: item.credentialId,
        name: item.displayName,
        provider: item.providerKey,
        spent: formatUsd(item.periodSpentUsd ?? '0', locale),
        // A key never funded in the ledger has no balance to run out: it only has no figure yet.
        remaining: funded ? formatUsd(item.remainingUsd, locale) : NO_FIGURE,
        depleted: funded && compareUsd(item.remainingUsd, '0') <= 0,
      };
    });
  });
}
