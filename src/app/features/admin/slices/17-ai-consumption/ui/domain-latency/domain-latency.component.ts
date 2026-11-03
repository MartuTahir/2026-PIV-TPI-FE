import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import {
  GenericChart,
  GenericChartPoint,
  GenericTable,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { RegionalFormatService } from '../../../../../../core/format';

import { domainLabelKey } from '../../data-access/ai-domain-labels';
import { DomainLatency } from '../../data-access/systems-aggregate';

const KEY = 'admin.aiConsumption.systems';

/**
 * p50 and p95 latency of each domain with calls, as the service measures them per domain. It is
 * not a distribution: the contract only gives these two percentiles. Two bar charts on the same
 * scale (so p50 and p95 compare at a glance without telling them apart by color) and, as their
 * text alternative, a table with the calls and both percentiles of every domain.
 */
@Component({
  selector: 'app-domain-latency',
  standalone: true,
  imports: [GenericChart, GenericTable, TPipe],
  template: `
    <section class="domain-latency" aria-labelledby="domain-latency-heading">
      <h2 id="domain-latency-heading" class="section-title">
        {{ 'admin.aiConsumption.systems.latencyTitle' | t }}
      </h2>
      <div class="charts">
        <generic-chart
          type="bar"
          valueAxis
          [caption]="'admin.aiConsumption.systems.latencyP50Chart' | t"
          [data]="p50Points()"
          [max]="scaleMax()"
          [valueFormat]="formatNumber"
          [summaryText]="summary"
        />
        <generic-chart
          type="bar"
          valueAxis
          [caption]="'admin.aiConsumption.systems.latencyP95Chart' | t"
          [data]="p95Points()"
          [max]="scaleMax()"
          [valueFormat]="formatNumber"
          [summaryText]="summary"
        />
      </div>
      <generic-table
        [columns]="columns()"
        [rows]="rows()"
        [searchable]="false"
        [pageSize]="rows().length"
        [caption]="'admin.aiConsumption.systems.latencyCaption' | t"
      />
    </section>
  `,
  styleUrl: './domain-latency.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DomainLatencyComponent {
  /** Domains with calls, in the order of the closed list. */
  readonly latency = input.required<readonly DomainLatency[]>();

  private readonly i18n = inject(I18nPort);
  private readonly regionalFormat = inject(RegionalFormatService);

  /** Both charts share the highest p95, so the bars of p50 and p95 are comparable. */
  protected readonly scaleMax = computed(() =>
    Math.max(1, ...this.latency().map(item => item.p95)),
  );

  protected readonly p50Points = computed<GenericChartPoint[]>(() =>
    this.latency().map(item => ({ label: this.labelOf(item), value: item.p50 })),
  );

  protected readonly p95Points = computed<GenericChartPoint[]>(() =>
    this.latency().map(item => ({ label: this.labelOf(item), value: item.p95 })),
  );

  protected readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'domain', header: this.i18n.t(`${KEY}.domain`) },
      { key: 'calls', header: this.i18n.t(`${KEY}.calls`), align: 'right' },
      { key: 'p50', header: this.i18n.t(`${KEY}.p50`), align: 'right' },
      { key: 'p95', header: this.i18n.t(`${KEY}.p95`), align: 'right' },
    ];
  });

  protected readonly rows = computed<GenericTableRow[]>(() =>
    this.latency().map(item => ({
      domain: this.labelOf(item),
      calls: this.formatNumber(item.calls),
      p50: this.formatNumber(item.p50),
      p95: this.formatNumber(item.p95),
    })),
  );

  protected readonly formatNumber = (value: number): string => this.regionalFormat.number(value);

  protected readonly summary = (count: number, max: string): string =>
    this.i18n.t(`${KEY}.chartSummary`, { count, max });

  private labelOf(item: DomainLatency): string {
    this.i18n.lang();
    return this.i18n.t(domainLabelKey(item.domain));
  }
}
