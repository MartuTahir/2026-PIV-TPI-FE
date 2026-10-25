import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericBadge, GenericSectionCard, GenericStat } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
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
  private readonly i18n = inject(I18nPort);
  readonly metrics = computed(() => {
    const usage = this.usage();
    const format = new Intl.NumberFormat(this.i18n.locale());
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
          : this.i18n.t('aiCredits.tokens.recorded'),
    }));
  });
}
