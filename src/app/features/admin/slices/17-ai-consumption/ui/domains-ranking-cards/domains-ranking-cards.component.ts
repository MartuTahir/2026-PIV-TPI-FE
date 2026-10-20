import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericBadge, GenericButton, GenericCard, ViewMode } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';

import { ConsumptionFilters, DomainConsumption } from '../../data-access/ai-consumption.models';
import { domainLabelKey } from '../../data-access/ai-domain-labels';
import { formatPercent, formatUsd } from '../../data-access/decimal-usd';

/**
 * Presentational cards view for domain consumption ranking, following the container/presentational
 * pattern and list-views skills guidelines.
 */
@Component({
  selector: 'app-domains-ranking-cards',
  standalone: true,
  imports: [GenericBadge, GenericButton, GenericCard, TPipe],
  template: `
    <ul class="cards-grid" role="list">
      @for (item of cards(); track item.domain) {
        <li class="card-item">
          <generic-card class="domain-card">
            <div class="card-content">
              <header class="card-header">
                <h3 class="domain-title">{{ item.label }}</h3>
                <generic-badge tone="primary">{{ item.costFormatted }}</generic-badge>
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
                <generic-button
                  variant="quiet"
                  size="sm"
                  [ariaLabel]="
                    'admin.aiConsumption.domainsRanking.viewDetailAria' | t: { domain: item.label }
                  "
                  (click)="detailRequested.emit(item.domain)"
                >
                  {{ 'admin.aiConsumption.domainsRanking.viewDetail' | t }}
                  <span aria-hidden="true">&rarr;</span>
                </generic-button>
              </footer>
            </div>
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
      display: flex;
      flex-direction: column;
      height: 100%;
    }
    .domain-card {
      display: flex;
      flex-direction: column;
      height: 100%;
      width: 100%;
    }
    .card-content {
      display: flex;
      flex-direction: column;
      height: 100%;
      box-sizing: border-box;
    }
    .card-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 1rem;
      gap: 0.5rem;
      min-height: 2.75rem;
    }
    .domain-title {
      font-size: 1.1rem;
      font-weight: 700;
      margin: 0;
      color: var(--tpi-text, #f8fafc);
      line-height: 1.3;
    }
    .metrics-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.75rem;
      margin: 0 0 1.25rem 0;
      padding: 0.75rem;
      background: var(--tpi-surface-alt, #18191b);
      border-radius: var(--radius-control, 4px);
      flex: 1 1 auto;
    }
    .metric {
      display: flex;
      flex-direction: column;
      justify-content: center;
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
      margin-top: auto;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DomainsRankingCardsComponent {
  readonly items = input.required<readonly DomainConsumption[]>();
  readonly filters = input<ConsumptionFilters>({ includeNonAi: false });
  readonly viewMode = input<ViewMode>('cards');

  /** Emitted when the user requests the detail drawer for a domain. */
  readonly detailRequested = output<string>();

  private readonly i18n = inject(I18nPort);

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
