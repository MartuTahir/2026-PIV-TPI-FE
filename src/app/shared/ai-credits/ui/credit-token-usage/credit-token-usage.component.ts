import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericBadge, GenericSectionCard, GenericStat } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { RegionalFormatService } from '../../../../core/format';
import { CreditPhysicalUsage } from '../../data-access/ai-credit.models';

@Component({
  selector: 'app-credit-token-usage',
  imports: [GenericBadge, GenericSectionCard, GenericStat, TPipe],
  templateUrl: './credit-token-usage.component.html',
  styleUrl: './credit-token-usage.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CreditTokenUsageComponent {
  readonly usage = input.required<CreditPhysicalUsage>();
  readonly title = input.required<string>();
  readonly description = input('');
  readonly headingLevel = input<2 | 3>(2);
  /**
   * Plain wording for students: everyday labels, a short day/month period, no evidence counters
   * and a hint only when a total is incomplete. The default keeps the detailed wording.
   */
  readonly simple = input(false);
  private readonly i18n = inject(I18nPort);
  private readonly regionalFormat = inject(RegionalFormatService);
  readonly labelPrefix = computed(() => (this.simple() ? 'aiCredits.usage.' : 'aiCredits.tokens.'));
  readonly period = computed(() => {
    const { from, to } = this.usage();
    if (!this.simple()) return this.i18n.t('aiCredits.tokens.period', { from, to });
    // The reported days are UTC calendar dates: format them in UTC so they never shift a day.
    const format = new Intl.DateTimeFormat(this.i18n.locale(), {
      day: '2-digit',
      month: '2-digit',
      timeZone: 'UTC',
    });
    // Some locales (es-AR) ignore '2-digit' for the day, so each part is padded explicitly.
    const day = (value: string): string => {
      const date = new Date(`${value}T00:00:00Z`);
      if (Number.isNaN(date.getTime())) return value;
      return format
        .formatToParts(date)
        .map(part =>
          part.type === 'day' || part.type === 'month' ? part.value.padStart(2, '0') : part.value,
        )
        .join('');
    };
    return this.i18n.t('aiCredits.usage.period', { from: day(from), to: day(to) });
  });
  readonly metrics = computed(() => {
    const usage = this.usage();
    const format = { format: (n: number): string => this.regionalFormat.number(n) };
    return [
      { key: 'input', value: usage.tokensIn, known: usage.knownTokensIn },
      { key: 'output', value: usage.tokensOut, known: usage.knownTokensOut },
      { key: 'total', value: usage.tokensTotal, known: usage.knownTokensTotal },
    ].map(metric => ({
      ...metric,
      text: format.format(metric.value ?? metric.known),
      hint:
        metric.value === null
          ? this.i18n.t('aiCredits.tokens.incomplete')
          : this.simple()
            ? ''
            : this.i18n.t('aiCredits.tokens.recorded'),
    }));
  });
}
