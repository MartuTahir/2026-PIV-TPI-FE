import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { GenericButton, GenericCallout, GenericSkeleton } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { AiConsumptionService } from '../../../admin/slices/17-ai-consumption/data-access/ai-consumption.service';
import {
  compareUsd,
  formatUsd,
} from '../../../admin/slices/17-ai-consumption/data-access/decimal-usd';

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

  /** The teacher has no keys (or the service has no data for them): nothing to show, not an error. */
  readonly empty = computed(() => {
    const error = this.funds.error() as { status?: number } | undefined;
    return error?.status === 403 || error?.status === 404;
  });

  readonly rows = computed<MyKeyConsumptionRow[]>(() => {
    const locale = this.i18n.locale();
    return (this.funds.value()?.items ?? []).map(item => ({
      id: item.credentialId,
      name: item.displayName,
      provider: item.providerKey,
      spent: formatUsd(item.periodSpentUsd ?? '0', locale),
      remaining: formatUsd(item.remainingUsd, locale),
      // A key never funded in the ledger has no balance to run out: it only has no figure yet.
      depleted: compareUsd(item.fundedUsd, '0') > 0 && compareUsd(item.remainingUsd, '0') <= 0,
    }));
  });
}
