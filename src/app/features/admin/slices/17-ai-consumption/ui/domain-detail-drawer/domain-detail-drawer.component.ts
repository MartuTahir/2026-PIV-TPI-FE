import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import { GenericDrawer, GenericSectionCard, GenericStat } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';

import { I18nPort, TPipe } from '../../../../../../core/i18n';

import { AiDomain, DomainDetail } from '../../data-access/ai-consumption.models';
import { domainLabelKey } from '../../data-access/ai-domain-labels';
import { ConsumptionProblem } from '../../data-access/consumption-error';
import { formatPercent, formatUsd } from '../../data-access/decimal-usd';
import { ConsumptionStateComponent } from '../consumption-state/consumption-state.component';
import { DomainModelsTableComponent } from '../domain-models-table/domain-models-table.component';
import { EstimatedAmountsNoteComponent } from '../estimated-amounts-note/estimated-amounts-note.component';

/**
 * Presentational drawer component displaying the detailed consumption breakdown of an AI domain.
 * Opens on the right side over the ranking table/cards upon selecting "Ver detalle" from the actions menu.
 */
@Component({
  selector: 'app-domain-detail-drawer',
  standalone: true,
  imports: [
    ConsumptionStateComponent,
    DomainModelsTableComponent,
    EstimatedAmountsNoteComponent,
    GenericDrawer,
    GenericSectionCard,
    GenericStat,
    OverlayFocusDirective,
    TPipe,
  ],
  template: `
    <generic-drawer
      [open]="open()"
      side="right"
      size="lg"
      [title]="title()"
      [subtitle]="'admin.aiConsumption.domainDetail.subtitle' | t"
      [closeLabel]="'admin.aiConsumption.domainDetail.close' | t"
      (closed)="closed.emit()"
    >
      <app-consumption-state
        [loading]="loading()"
        [problem]="problem()"
        [empty]="!detail()"
        [emptyTitleKey]="'admin.aiConsumption.domainDetail.periodEmptyTitle'"
        [emptyDescriptionKey]="'admin.aiConsumption.domainDetail.periodEmptyDescription'"
        (retry)="retry.emit()"
      >
        <app-estimated-amounts-note />

        @if (detail(); as data) {
          <div class="drawer-content">
            <section class="kpi-section" aria-labelledby="drawer-kpi-heading">
              <h3 id="drawer-kpi-heading" class="tpi-sr-only">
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

            <generic-section-card
              class="latency-section"
              [title]="'admin.aiConsumption.domainDetail.latencyTitle' | t"
              [headingLevel]="3"
            >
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
            </generic-section-card>

            <app-domain-models-table [models]="data.models" />
          </div>
        }
      </app-consumption-state>
    </generic-drawer>
  `,
  styleUrl: './domain-detail-drawer.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DomainDetailDrawerComponent {
  private readonly i18n = inject(I18nPort);

  /** Whether the drawer is open. */
  readonly open = input(false);

  /** Functional domain key. */
  readonly domain = input<AiDomain | null>(null);

  /** Domain detailed consumption data. */
  readonly detail = input<DomainDetail | null>(null);

  /** Loading state flag. */
  readonly loading = input(false);

  /** Problem details on error. */
  readonly problem = input<ConsumptionProblem | null>(null);

  /** Emitted when the drawer is closed. */
  readonly closed = output<void>();

  /** Emitted when retry is clicked on an error state. */
  readonly retry = output<void>();

  readonly title = computed(() => {
    this.i18n.lang();
    const d = this.domain();
    return d ? this.i18n.t(domainLabelKey(d)) : '';
  });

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
