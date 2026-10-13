import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericBadge, GenericCard, ViewMode } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';

import { ConsumptionFilters, DomainConsumption } from '../../data-access/ai-consumption.models';
import { domainLabelKey } from '../../data-access/ai-domain-labels';
import { toFilterParams } from '../../data-access/ai-consumption.service';
import { formatPercent, formatUsd } from '../../data-access/decimal-usd';

/**
 * Presentational cards view for domain consumption ranking, following the container/presentational
 * pattern and list-views skills guidelines.
 */
@Component({
  selector: 'app-domains-ranking-cards',
  standalone: true,
  imports: [GenericBadge, GenericCard, RouterLink, TPipe],
  template: `
    <ul class="cards-grid" role="list">
      @for (item of cards(); track item.domain) {
        <li class="card-item">
          <generic-card>
            <header class="card-header">
              <h3 class="domain-title">{{ item.label }}</h3>
              <generic-badge variant="primary">{{ item.costFormatted }}</generic-badge>
            </header>

            <dl class="metrics-grid">
              <div class="metric">
                <dt>{{ 'admin.aiConsumption.domainsRanking.calls' | t }}</dt>
                <dd>{{ item.callsFormatted }}</dd>
              </div>
              <div class="metric">
                <dt>{{ 'admin.aiConsumption.domainsRanking.avgCost' | t }}</dt>
                <dd>{{ item.avgCostFormatted }}</dd>
              </div>
              <div class="metric">
                <dt>{{ 'admin.aiConsumption.domainsRanking.tokens' | t }}</dt>
                <dd>{{ item.tokensFormatted }}</dd>
              </div>
              <div class="metric">
                <dt>{{ 'admin.aiConsumption.domainsRanking.errors' | t }}</dt>
                <dd [class.has-errors]="item.errors > 0">{{ item.errorsFormatted }}</dd>
              </div>
            </dl>

            <footer class="card-footer">
              <a
                class="detail-link"
                [routerLink]="['/admin/ai-consumption/domains', item.domain]"
                [queryParams]="queryParams()"
                [attr.aria-label]="
                  'admin.aiConsumption.domainsRanking.viewDetailAria' | t: { domain: item.label }
                "
              >
                {{ 'admin.aiConsumption.domainsRanking.viewDetail' | t }}
                <span aria-hidden="true">&rarr;</span>
              </a>
            </footer>
          </generic-card>
        </li>
      }
    </ul>
  `,
  styles: `
    :host {
      display: block;
    }
    .cards-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
      gap: 1rem;
      list-style: none;
      padding: 0;
      margin: 0;
    }
    .card-item {
      display: block;
    }
    .card-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 1rem;
      gap: 0.5rem;
    }
    .domain-title {
      font-size: 1.1rem;
      font-weight: 700;
      margin: 0;
      color: var(--tpi-text, #f8fafc);
    }
    .cost-badge {
      font-family: var(--font-arcade, monospace);
      font-weight: 700;
      font-size: 1rem;
      color: var(--tpi-primary, #60a5fa);
    }
    .metrics-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.75rem;
      margin: 0 0 1.25rem 0;
      padding: 0.75rem;
      background: var(--tpi-surface-alt, #18191b);
      border-radius: 4px;
    }
    .metric dt {
      font-size: 0.75rem;
      color: var(--tpi-text-secondary, #94a3b8);
      margin-bottom: 0.15rem;
    }
    .metric dd {
      font-size: 0.9rem;
      font-weight: 600;
      margin: 0;
      color: var(--tpi-text, #f8fafc);
      font-variant-numeric: tabular-nums;
    }
    .has-errors {
      color: var(--tpi-danger, #f87171);
    }
    .card-footer {
      display: flex;
      justify-content: flex-end;
      border-top: 1px solid var(--tpi-border, #282f3d);
      padding-top: 0.75rem;
    }
    .detail-link {
      color: var(--tpi-primary, #60a5fa);
      text-decoration: none;
      font-size: 0.875rem;
      font-weight: 600;
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
    }
    .detail-link:hover,
    .detail-link:focus-visible {
      text-decoration: underline;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DomainsRankingCardsComponent {
  readonly items = input.required<readonly DomainConsumption[]>();
  readonly filters = input<ConsumptionFilters>({ includeNonAi: false });
  readonly viewMode = input<ViewMode>('cards');

  private readonly i18n = inject(I18nPort);

  protected readonly queryParams = computed(() => {
    const params: Record<string, string | number | boolean> = {
      ...toFilterParams(this.filters()),
    };
    if (this.viewMode() === 'cards') {
      params['view'] = 'cards';
    }
    return params;
  });

  protected readonly cards = computed(() => {
    const locale = this.i18n.locale();
    const numberFormatter = new Intl.NumberFormat(locale);

    return this.items().map(item => ({
      domain: item.domain,
      label: this.i18n.t(domainLabelKey(item.domain)),
      callsFormatted: numberFormatter.format(item.calls),
      tokensFormatted: `${numberFormatter.format(item.tokensIn)} / ${numberFormatter.format(item.tokensOut)}`,
      costFormatted: formatUsd(item.costUsd, locale),
      avgCostFormatted: formatUsd(item.avgCostPerCallUsd, locale),
      errors: item.errors,
      errorsFormatted:
        item.errors > 0
          ? `${numberFormatter.format(item.errors)} (${formatPercent(item.errorRatePct, locale)})`
          : '0',
    }));
  });
}
