import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';

import { GenericBadge, GenericButton } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { creditLabelKey } from '../../../../../../shared/ai-credits/data-access/ai-credit-format';
import { CreditAmountComponent } from '../../../../../../shared/ai-credits/ui/credit-amount/credit-amount.component';

import { AdminCreditMovement } from '../../data-access/admin-ai-credit.models';
import { creditUsdText } from '../../data-access/admin-ai-credit-format';

/**
 * Rows of one view of the history of an account: movements, reservations or events, in the order
 * of the service. A reservation is not posted and an event is a transition: neither shows as a
 * charge. Each row opens its detail (origin, attempt, operation) in the page's drawer.
 */
@Component({
  selector: 'app-credit-movements-list',
  imports: [DatePipe, GenericBadge, GenericButton, CreditAmountComponent, TPipe],
  templateUrl: './credit-movements-list.component.html',
  styleUrl: './credit-movements-list.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CreditMovementsListComponent {
  protected readonly i18n = inject(I18nPort);

  /** Rows to show. */
  readonly items = input.required<AdminCreditMovement[]>();

  /** The admin asked for the detail of a row. */
  readonly detailRequested = output<AdminCreditMovement>();

  protected readonly labelKey = creditLabelKey;

  /**
   * USD of an amount, every decimal the service sent.
   *
   * @param usd amount in USD; null when unknown.
   * @returns the text to show.
   */
  protected usd(usd: string | null | undefined): string {
    return creditUsdText(usd ?? null, this.i18n.locale(), this.i18n.t('aiCredits.unknown'));
  }
}
