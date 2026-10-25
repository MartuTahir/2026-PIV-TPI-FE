import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';

import { GenericBadge, GenericButton } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';

import { CreditPhysicalCall } from '../../data-access/admin-ai-credit.models';
import { creditUsdText } from '../../data-access/admin-ai-credit-format';
import { AdminCreditAmountComponent } from '../admin-credit-amount/admin-credit-amount.component';
import { domainLabel } from '../../data-access/ai-domain-labels';

/**
 * Physical attempts of the durable call log, in the order of the service. Tokens, physical cost
 * and the charge to the student stay apart: an attempt can have tokens and cost without charging
 * the student, and a null is unknown, never zero. Each row opens its detail in the page's drawer.
 */
@Component({
  selector: 'app-credit-calls-list',
  imports: [DatePipe, GenericBadge, GenericButton, AdminCreditAmountComponent, TPipe],
  templateUrl: './credit-calls-list.component.html',
  styleUrl: './credit-calls-list.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CreditCallsListComponent {
  protected readonly i18n = inject(I18nPort);

  /** Attempts to show. */
  readonly items = input.required<CreditPhysicalCall[]>();

  /** The admin asked for the detail of an attempt. */
  readonly detailRequested = output<CreditPhysicalCall>();

  /**
   * Name of the feature of an attempt; a domain the screen does not know keeps a neutral label.
   *
   * @param domain domain as the service sends it.
   * @returns its name.
   */
  protected domain(domain: string): string {
    return domainLabel(domain, this.i18n);
  }

  /**
   * Tokens of an attempt; null is unknown.
   *
   * @param value tokens, or null.
   * @returns the text to show.
   */
  protected tokens(value: number | null): string {
    return value === null
      ? this.i18n.t('admin.aiConsumption.credits.amount.unknown')
      : new Intl.NumberFormat(this.i18n.locale()).format(value);
  }

  /**
   * USD of an amount, every decimal the service sent.
   *
   * @param usd amount in USD; null when unknown.
   * @returns the text to show.
   */
  protected usd(usd: string | null): string {
    return creditUsdText(
      usd,
      this.i18n.locale(),
      this.i18n.t('admin.aiConsumption.credits.amount.unknown'),
    );
  }
}
