import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

import { GenericBackLink, GenericButton, GenericEmptyState, GenericStat } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';

import {
  AiDomain,
  ConsumptionFilters,
  isAiDomain,
  normalizeConsumptionFilters,
} from '../../data-access/ai-consumption.models';
import { domainLabelKey } from '../../data-access/ai-domain-labels';
import { AiConsumptionService, toFilterParams } from '../../data-access/ai-consumption.service';
import { toConsumptionProblem } from '../../data-access/consumption-error';
import { formatPercent, formatUsd } from '../../data-access/decimal-usd';
import { ConsumptionStateComponent } from '../../ui/consumption-state/consumption-state.component';
import { DomainModelsTableComponent } from '../../ui/domain-models-table/domain-models-table.component';
import { EstimatedAmountsNoteComponent } from '../../ui/estimated-amounts-note/estimated-amounts-note.component';

/**
 * Container page for the detailed consumption view of a specific AI domain (Prompt 3).
 * Displays key KPIs (cost, calls, latency percentiles) and the breakdown of models used.
 */
@Component({
  selector: 'app-domain-detail-page',
  standalone: true,
  imports: [
    GenericBackLink,
    GenericButton,
    GenericEmptyState,
    GenericStat,
    TPipe,
    ConsumptionStateComponent,
    DomainModelsTableComponent,
    EstimatedAmountsNoteComponent,
  ],
  template: `
    <article class="domain-detail-page" aria-labelledby="domain-detail-title">
      <nav class="back-nav" [attr.aria-label]="'admin.aiConsumption.domainDetail.backNavAria' | t">
        <generic-back-link
          [href]="backUrl()"
          [label]="'admin.aiConsumption.domainDetail.backToRanking' | t"
          (click)="onBackClick($event)"
        />
      </nav>

      @if (!isValidDomain()) {
        <generic-empty-state
          [title]="'admin.aiConsumption.domainDetail.notFoundTitle' | t"
          [description]="'admin.aiConsumption.domainDetail.notFoundDescription' | t"
        >
          <div action>
            <generic-button variant="secondary" size="sm" (click)="goToRanking()">
              {{ 'admin.aiConsumption.domainDetail.backToRanking' | t }}
            </generic-button>
          </div>
        </generic-empty-state>
      } @else {
        <header class="page-header">
          <h2 id="domain-detail-title" class="page-title">
            {{ domainLabel() }}
          </h2>
          <p class="page-subtitle">
            {{ 'admin.aiConsumption.domainDetail.subtitle' | t }}
          </p>
        </header>

        <app-consumption-state
          [loading]="query.isLoading()"
          [problem]="problem()"
          [empty]="isEmpty()"
          [emptyTitleKey]="'admin.aiConsumption.domainDetail.periodEmptyTitle'"
          [emptyDescriptionKey]="'admin.aiConsumption.domainDetail.periodEmptyDescription'"
          (retry)="query.reload()"
        >
          <app-estimated-amounts-note />

          @if (detail(); as data) {
            <section class="kpi-section" aria-labelledby="kpi-heading">
              <h3 id="kpi-heading" class="sr-only">
                {{ 'admin.aiConsumption.domainDetail.metricsTitle' | t }}
              </h3>

              <div class="kpi-grid">
                <generic-stat
                  [label]="'admin.aiConsumption.domainDetail.totalCost' | t"
                  [value]="formatCost(data.costUsd)"
                  tone="primary"
                />

                <generic-stat
                  [label]="'admin.aiConsumption.domainDetail.totalCalls' | t"
                  [value]="formatNumber(data.calls)"
                />

                <generic-stat
                  [label]="'admin.aiConsumption.domainDetail.avgCostPerCall' | t"
                  [value]="formatCost(data.avgCostPerCallUsd)"
                />

                <generic-stat
                  [label]="'admin.aiConsumption.domainDetail.errorRate' | t"
                  [value]="formatErrorRate(data.errorRatePct)"
                  [hint]="'(' + formatNumber(data.errors) + ')'"
                  [tone]="data.errors > 0 ? 'danger' : 'neutral'"
                />
              </div>
            </section>

            <section class="latency-section" aria-labelledby="latency-heading">
              <h3 id="latency-heading" class="section-title">
                {{ 'admin.aiConsumption.domainDetail.latencyTitle' | t }}
              </h3>
              <div class="latency-grid">
                <div class="latency-item">
                  <span class="latency-label">
                    {{ 'admin.aiConsumption.domainDetail.latencyP50' | t }}
                  </span>
                  <span class="latency-val font-mono">
                    {{
                      'admin.aiConsumption.domainDetail.latencyUnit'
                        | t: { value: formatNumber(data.latencyMs.p50) }
                    }}
                  </span>
                </div>

                <div class="latency-item">
                  <span class="latency-label">
                    {{ 'admin.aiConsumption.domainDetail.latencyP95' | t }}
                  </span>
                  <span class="latency-val font-mono">
                    {{
                      'admin.aiConsumption.domainDetail.latencyUnit'
                        | t: { value: formatNumber(data.latencyMs.p95) }
                    }}
                  </span>
                </div>
              </div>
            </section>

            <app-domain-models-table [models]="data.models" />
          }
        </app-consumption-state>
      }
    </article>
  `,
  styles: `
    :host {
      display: block;
    }
    .domain-detail-page {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
    }
    .back-nav {
      margin-bottom: 0.5rem;
    }
    .page-header {
      margin-bottom: 0.5rem;
    }
    .page-title {
      font-size: 1.5rem;
      font-weight: 700;
      margin: 0 0 0.25rem 0;
      color: var(--tpi-text, #f8fafc);
    }
    .page-subtitle {
      font-size: 0.875rem;
      color: var(--tpi-text-secondary, #94a3b8);
      margin: 0;
    }
    .kpi-section {
      margin-bottom: 1.5rem;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 1rem;
    }
    .kpi-card {
      background: var(--tpi-surface, #1e1f21);
      border: 1px solid var(--tpi-border, #282f3d);
      border-radius: 6px;
      padding: 1rem;
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
    }
    .kpi-label {
      font-size: 0.8rem;
      color: var(--tpi-text-secondary, #94a3b8);
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .kpi-value {
      font-size: 1.35rem;
      font-weight: 700;
      color: var(--tpi-text, #f8fafc);
      font-variant-numeric: tabular-nums;
    }
    .kpi-value.highlight {
      font-family: var(--font-arcade, monospace);
      color: var(--tpi-primary, #60a5fa);
    }
    .kpi-value.danger {
      color: var(--tpi-danger, #f87171);
    }
    .error-count {
      font-size: 0.85rem;
      font-weight: 400;
      color: var(--tpi-text-secondary, #94a3b8);
      margin-left: 0.25rem;
    }
    .latency-section {
      background: var(--tpi-surface, #1e1f21);
      border: 1px solid var(--tpi-border, #282f3d);
      border-radius: 6px;
      padding: 1rem 1.25rem;
      margin-bottom: 1.5rem;
    }
    .section-title {
      font-size: 1rem;
      font-weight: 700;
      color: var(--tpi-text, #f8fafc);
      margin: 0 0 0.75rem 0;
    }
    .latency-grid {
      display: flex;
      gap: 2rem;
      flex-wrap: wrap;
    }
    .latency-item {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }
    .latency-label {
      font-size: 0.75rem;
      color: var(--tpi-text-secondary, #94a3b8);
      font-weight: 600;
    }
    .latency-val {
      font-size: 1.1rem;
      font-weight: 600;
      color: var(--tpi-text, #f8fafc);
    }
    .font-mono {
      font-family: var(--font-arcade, monospace);
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DomainDetailPageComponent {
  private readonly service = inject(AiConsumptionService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);

  private readonly paramMap = toSignal(this.route.paramMap, { requireSync: true });
  private readonly queryParamMap = toSignal(this.route.queryParamMap, { requireSync: true });

  readonly rawDomain = computed(() => {
    return this.paramMap().get('domain') ?? '';
  });

  readonly isValidDomain = computed(() => {
    return isAiDomain(this.rawDomain());
  });

  readonly targetDomain = computed<AiDomain | undefined>(() => {
    const raw = this.rawDomain();
    return isAiDomain(raw) ? raw : undefined;
  });

  readonly domainLabel = computed(() => {
    const d = this.targetDomain();
    return d ? this.i18n.t(domainLabelKey(d)) : '';
  });

  readonly filters = computed<ConsumptionFilters>(() => {
    const q = this.queryParamMap();
    return normalizeConsumptionFilters({
      from: q.get('from') ?? undefined,
      to: q.get('to') ?? undefined,
      includeNonAi: q.get('include_non_ai') === 'true',
    });
  });

  readonly queryParams = computed(() => {
    const view = this.queryParamMap().get('view');
    return {
      ...toFilterParams(this.filters()),
      ...(view ? { view } : {}),
    };
  });

  readonly backUrl = computed(() => {
    const params = new URLSearchParams();
    const p = this.queryParams();
    for (const [k, v] of Object.entries(p)) {
      params.set(k, String(v));
    }
    const queryStr = params.toString();
    return queryStr ? `/admin/ai-consumption/domains?${queryStr}` : '/admin/ai-consumption/domains';
  });

  readonly query = this.service.domainDetailResource(this.targetDomain, this.filters);

  readonly detail = computed(() => (this.query.hasValue() ? this.query.value() : undefined));

  readonly isEmpty = computed(() => {
    const d = this.detail();
    return d?.calls === 0;
  });

  readonly problem = computed(() => {
    const error = this.query.error();
    return error ? toConsumptionProblem(error) : null;
  });

  protected onBackClick(event: MouseEvent): void {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    this.goToRanking();
  }

  protected goToRanking(): void {
    void this.router.navigate(['/admin/ai-consumption/domains'], {
      queryParams: this.queryParams(),
    });
  }

  protected formatCost(val: string): string {
    return formatUsd(val, this.i18n.locale());
  }

  protected formatErrorRate(val: string): string {
    return formatPercent(val, this.i18n.locale());
  }

  protected formatNumber(num: number): string {
    return new Intl.NumberFormat(this.i18n.locale()).format(num);
  }
}
