import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericSegmentedOption,
  GenericSelectOption,
  GenericSpinner,
  GenericTableColumn,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';

import {
  AI_CALL_DOMAINS,
  AiCallDomain,
  TimeseriesGranularity,
  TimeseriesQuery,
} from '../../data-access/ai-consumption-timeseries.models';
import { AiConsumptionTimeseriesService } from '../../data-access/ai-consumption-timeseries.service';
import { domainLabelKey, isAiCallDomain } from '../../data-access/ai-call-domain';
import { problemMessage, readConsumptionProblem } from '../../data-access/consumption-problem';
import {
  formatUsd,
  formatUtcDate,
  hasNoConsumption,
  periodLabel,
  toChartValue,
} from '../../data-access/timeseries-format';
import { defaultRange, validateRange } from '../../data-access/timeseries-range';
import {
  TimeseriesBar,
  TimeseriesChartComponent,
} from '../../ui/timeseries-chart/timeseries-chart.component';
import { TimeseriesFiltersComponent } from '../../ui/timeseries-filters/timeseries-filters.component';
import {
  TimeseriesTableComponent,
  TimeseriesTableRow,
} from '../../ui/timeseries-table/timeseries-table.component';

/** Granularity the screen opens with: weeks read well over the default three months. */
export const DEFAULT_GRANULARITY: TimeseriesGranularity = 'week';

const GRANULARITIES: readonly TimeseriesGranularity[] = ['day', 'week', 'month'];

const TABLE_COLUMN_KEYS = [
  'periodStart',
  'periodEnd',
  'cost',
  'calls',
  'tokensIn',
  'tokensOut',
  'status',
] as const;

const NUMERIC_COLUMNS: ReadonlySet<string> = new Set(['cost', 'calls', 'tokensIn', 'tokensOut']);

function isGranularity(value: string): value is TimeseriesGranularity {
  return (GRANULARITIES as readonly string[]).includes(value);
}

/**
 * Evolution of the AI consumption (subscreen of "Consumo de IA", ADMIN): cost per day, week or
 * month, for every domain or one, read from llm-service (Tema 07). Periods are cut and shown in
 * UTC; the server sends every period of the range, also the empty ones, so nothing is filled in or
 * dropped here. The table repeats the chart with the exact figures, as its accessible alternative.
 */
@Component({
  selector: 'app-ai-consumption-timeseries-page',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericSpinner,
    GenericTitle,
    TPipe,
    TimeseriesChartComponent,
    TimeseriesFiltersComponent,
    TimeseriesTableComponent,
  ],
  templateUrl: './ai-consumption-timeseries-page.component.html',
  styleUrl: './ai-consumption-timeseries-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AiConsumptionTimeseriesPageComponent {
  private readonly service = inject(AiConsumptionTimeseriesService);
  private readonly i18n = inject(I18nPort);

  private readonly initialRange = defaultRange(new Date());

  readonly granularity = signal<TimeseriesGranularity>(DEFAULT_GRANULARITY);
  /** Selected domain; `''` shows the total of every domain. */
  readonly domain = signal<AiCallDomain | ''>('');
  readonly from = signal(this.initialRange.from);
  readonly to = signal(this.initialRange.to);
  readonly includeNonAi = signal(false);

  /** Problem of the range, checked before asking: an invalid range sends no request. */
  readonly rangeProblem = computed(() => validateRange(this.from(), this.to()));

  /** Filters of the request, or `undefined` while the range is invalid. */
  readonly query = computed<TimeseriesQuery | undefined>(() =>
    this.rangeProblem()
      ? undefined
      : {
          granularity: this.granularity(),
          domain: this.domain() || null,
          from: this.from(),
          to: this.to(),
          includeNonAi: this.includeNonAi(),
        },
  );

  readonly timeseries = this.service.timeseriesResource(() => this.query());

  private readonly locale = computed(() => this.i18n.locale());

  /**
   * Last answer of the server, or `undefined`. Read through `hasValue()`: `value()` throws while the
   * resource is in an error state, and the page must still render the error.
   */
  readonly response = computed(() =>
    this.timeseries.hasValue() ? this.timeseries.value() : undefined,
  );

  readonly points = computed(() => this.response()?.points ?? []);

  readonly isEmpty = computed(() => hasNoConsumption(this.points()));

  /** Message of the failed request, or `null`. */
  readonly loadError = computed<string | null>(() => {
    const error = this.timeseries.error();
    if (!error) {
      return null;
    }
    const message = problemMessage(readConsumptionProblem(error));
    return this.i18n.t(message.key, message.params);
  });

  readonly rangeError = computed(() => {
    const problem = this.rangeProblem();
    return problem ? this.i18n.t(`adminAiConsumption.timeseries.range.${problem}`) : '';
  });

  readonly granularityOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return GRANULARITIES.map(value => ({
      value,
      label: this.i18n.t(`adminAiConsumption.timeseries.granularity.${value}`),
    }));
  });

  readonly domainOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: '', label: this.i18n.t('adminAiConsumption.timeseries.allDomains') },
      ...AI_CALL_DOMAINS.map(value => ({ value, label: this.i18n.t(domainLabelKey(value)) })),
    ];
  });

  /** Domain the shown data belongs to, from the response; `null` is every domain. */
  readonly domainLabel = computed(() => {
    const domain = this.response()?.domain ?? (this.domain() || null);
    return domain
      ? this.i18n.t(domainLabelKey(domain))
      : this.i18n.t('adminAiConsumption.timeseries.allDomains');
  });

  readonly chartCaption = computed(() =>
    this.i18n.t(`adminAiConsumption.timeseries.chartCaption.${this.granularity()}`),
  );

  /** One bar per period; the running one says "(parcial)" in its label, not only in a color. */
  readonly chartBars = computed<TimeseriesBar[]>(() => {
    const locale = this.locale();
    const granularity = this.response()?.granularity ?? this.granularity();
    const partial = this.i18n.t('adminAiConsumption.timeseries.partialSuffix');
    return this.points().map(point => ({
      label: point.isPartial
        ? `${periodLabel(point, granularity, locale)} ${partial}`
        : periodLabel(point, granularity, locale),
      value: toChartValue(point.costUsd),
      amount: formatUsd(point.costUsd, locale),
      isPartial: point.isPartial,
    }));
  });

  readonly tableColumns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return TABLE_COLUMN_KEYS.map(key => ({
      key,
      header: this.i18n.t(`adminAiConsumption.timeseries.table.${key}`),
      align: NUMERIC_COLUMNS.has(key) ? 'right' : 'left',
    }));
  });

  readonly tableRows = computed<TimeseriesTableRow[]>(() => {
    const locale = this.locale();
    const count = new Intl.NumberFormat(locale);
    const partial = this.i18n.t('adminAiConsumption.timeseries.status.partial');
    const closed = this.i18n.t('adminAiConsumption.timeseries.status.closed');
    return this.points().map(point => ({
      periodStart: formatUtcDate(point.periodStart, locale),
      periodEnd: formatUtcDate(point.periodEnd, locale),
      cost: formatUsd(point.costUsd, locale),
      calls: count.format(point.calls),
      tokensIn: count.format(point.tokensIn),
      tokensOut: count.format(point.tokensOut),
      status: point.isPartial ? partial : closed,
      isPartial: point.isPartial,
    }));
  });

  setGranularity(value: string): void {
    if (isGranularity(value)) {
      this.granularity.set(value);
    }
  }

  setDomain(value: string): void {
    this.domain.set(isAiCallDomain(value) ? value : '');
  }

  setFrom(value: string): void {
    this.from.set(value);
  }

  setTo(value: string): void {
    this.to.set(value);
  }

  setIncludeNonAi(value: boolean): void {
    this.includeNonAi.set(value);
  }

  retry(): void {
    this.timeseries.reload();
  }
}
