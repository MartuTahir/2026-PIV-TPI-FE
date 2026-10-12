import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { I18nPort, TPipe } from '../../../../../../core/i18n';

import { ModelConsumption } from '../../data-access/ai-consumption.models';
import { formatUsd } from '../../data-access/decimal-usd';

/**
 * Presentational table displaying the models used inside a domain and their consumption.
 */
@Component({
  selector: 'app-domain-models-table',
  standalone: true,
  imports: [TPipe],
  template: `
    <section class="models-section" aria-labelledby="models-heading">
      <h3 id="models-heading" class="section-title">
        {{ 'admin.aiConsumption.domainDetail.modelsTitle' | t }}
      </h3>

      @if (models().length > 0) {
        <div class="table-container">
          <table
            class="models-table"
            [attr.aria-label]="'admin.aiConsumption.domainDetail.modelsCaption' | t"
          >
            <thead>
              <tr>
                <th scope="col">{{ 'admin.aiConsumption.domainDetail.provider' | t }}</th>
                <th scope="col">{{ 'admin.aiConsumption.domainDetail.model' | t }}</th>
                <th scope="col" class="num-col">
                  {{ 'admin.aiConsumption.domainsRanking.calls' | t }}
                </th>
                <th scope="col" class="num-col">
                  {{ 'admin.aiConsumption.domainsRanking.tokens' | t }}
                </th>
                <th scope="col" class="num-col">
                  {{ 'admin.aiConsumption.domainsRanking.cost' | t }}
                </th>
                <th scope="col" class="num-col">
                  {{ 'admin.aiConsumption.domainsRanking.errors' | t }}
                </th>
              </tr>
            </thead>
            <tbody>
              @for (item of rows(); track item.key) {
                <tr>
                  <td class="provider-key">{{ item.providerKey }}</td>
                  <td class="model-name">{{ item.model }}</td>
                  <td class="num-col">{{ item.callsFormatted }}</td>
                  <td class="num-col">{{ item.tokensFormatted }}</td>
                  <td class="num-col cost-val">{{ item.costFormatted }}</td>
                  <td class="num-col" [class.has-errors]="item.errors > 0">
                    {{ item.errorsFormatted }}
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <p class="empty-models">
          {{ 'admin.aiConsumption.domainDetail.noModels' | t }}
        </p>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }
    .models-section {
      margin-top: 1.5rem;
    }
    .section-title {
      font-size: 1.125rem;
      font-weight: 700;
      color: var(--tpi-text, #f8fafc);
      margin: 0 0 1rem 0;
    }
    .table-container {
      overflow-x: auto;
      border: 1px solid var(--tpi-border, #282f3d);
      border-radius: 6px;
      background: var(--tpi-surface, #1e1f21);
    }
    .models-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.875rem;
    }
    .models-table th,
    .models-table td {
      padding: 0.75rem 1rem;
      border-bottom: 1px solid var(--tpi-border, #282f3d);
      text-align: left;
    }
    .models-table th {
      color: var(--tpi-text-secondary, #94a3b8);
      font-weight: 600;
      white-space: nowrap;
      background: var(--tpi-surface-alt, #18191b);
    }
    .models-table tr:last-child td {
      border-bottom: none;
    }
    .provider-key {
      font-weight: 600;
      color: var(--tpi-text-secondary, #94a3b8);
    }
    .model-name {
      font-family: var(--font-arcade, monospace);
      font-weight: 600;
      color: var(--tpi-text, #f8fafc);
    }
    .num-col {
      text-align: right;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .cost-val {
      font-family: var(--font-arcade, monospace);
      font-weight: 600;
    }
    .has-errors {
      color: var(--tpi-danger, #f87171);
    }
    .empty-models {
      color: var(--tpi-text-secondary, #94a3b8);
      font-style: italic;
      margin: 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DomainModelsTableComponent {
  readonly models = input.required<readonly ModelConsumption[]>();

  private readonly i18n = inject(I18nPort);

  protected readonly rows = computed(() => {
    const locale = this.i18n.locale();
    const numberFormatter = new Intl.NumberFormat(locale);

    return this.models().map(item => ({
      key: `${item.providerKey}-${item.model}`,
      providerKey: item.providerKey,
      model: item.model,
      calls: item.calls,
      callsFormatted: numberFormatter.format(item.calls),
      tokensFormatted: `${numberFormatter.format(item.tokensIn)} / ${numberFormatter.format(item.tokensOut)}`,
      costFormatted: formatUsd(item.costUsd, locale),
      errors: item.errors,
      errorsFormatted: numberFormatter.format(item.errors),
    }));
  });
}
