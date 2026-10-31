import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';

import { GenericStat, Tone } from '@2026-p4-fe/ui';

import { formatRelativeTime, RegionalFormatService } from '../../../../../../core/format';
import { I18nPort } from '../../../../../../core/i18n';
import { errorRatePercent, MONITOR_KEY } from '../../data-access/ingestion-guidance';
import { IngestionOverview } from '../../data-access/ingestion-monitor.model';

/** One indicator of the summary: what it counts, its value and the line that defines it. */
interface SummaryStat {
  id: string;
  label: string;
  value: string;
  hint: string;
  tone: Tone;
}

/**
 * Summary of the ingestion over the selected period. Every figure is the backend's: the counts of
 * the period come from the rows of the period, and the summary is the sum of the sources, so the
 * table below never disagrees with it. Each indicator says in its hint how it is computed.
 */
@Component({
  selector: 'app-ingestion-summary',
  standalone: true,
  imports: [GenericStat],
  template: `
    <ul class="summary-grid" role="list">
      @for (stat of stats(); track stat.id) {
        <li>
          <generic-stat
            [label]="stat.label"
            [value]="stat.value"
            [hint]="stat.hint"
            [tone]="stat.tone"
          />
        </li>
      }
    </ul>
  `,
  styles: `
    :host {
      display: block;
    }

    .summary-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
      gap: 0.75rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    /* Every card is as tall as the tallest one, whatever the length of its hint: as in the KPI
       dashboard, the cell and the host of GenericStat are grids, so the bordered box the kit
       draws inside stretches to the row instead of stopping where its content ends. */
    .summary-grid > li,
    generic-stat {
      display: grid;
      min-width: 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IngestionSummaryComponent {
  private readonly i18n = inject(I18nPort);
  private readonly format = inject(RegionalFormatService);

  readonly overview = input.required<IngestionOverview>();

  readonly stats = computed<SummaryStat[]>(() => {
    // Reads the language first: `t()` alone tracks no signal.
    this.i18n.lang();
    const overview = this.overview();
    const t = (key: string, params?: Record<string, string | number>): string =>
      this.i18n.t(`${MONITOR_KEY}.summary.${key}`, params);
    const needAttention = overview.sourcesFailing + overview.sourcesDisconnected;
    const rate = errorRatePercent(overview.errorRate);
    return [
      {
        id: 'sources',
        label: t('sourcesLabel'),
        value: t('sourcesValue', { problems: needAttention, total: overview.sourcesTotal }),
        hint: t('sourcesHint', {
          active: overview.sourcesActive,
          idle: overview.sourcesIdle,
          disabled: overview.sourcesDisabled,
        }),
        tone: needAttention > 0 ? 'danger' : 'neutral',
      },
      {
        id: 'processed',
        label: t('processedLabel'),
        value: this.format.number(overview.eventsProcessed),
        hint: t('processedHint'),
        tone: 'neutral',
      },
      {
        id: 'open',
        label: t('openLabel'),
        value: this.format.number(overview.openFailures),
        hint: t('openHint', { recovered: overview.recoveredFailures }),
        tone: overview.openFailures > 0 ? 'danger' : 'neutral',
      },
      {
        id: 'rate',
        label: t('rateLabel'),
        value: rate === null ? t('noData') : `${this.format.number(rate, '1.0-2')} %`,
        hint: rate === null ? t('rateNoDataHint') : t('rateHint', { failures: overview.failures }),
        tone: rate !== null && rate > 0 ? 'gold' : 'neutral',
      },
      {
        id: 'last',
        label: t('lastLabel'),
        value:
          overview.lastProcessedAt === null
            ? t('never')
            : formatRelativeTime(overview.lastProcessedAt, {
                locale: this.i18n.locale(),
                now: Date.parse(overview.generatedAt),
              }),
        hint:
          overview.lastProcessedAt === null
            ? t('neverHint')
            : t('lastHint', { at: this.format.dateTime(overview.lastProcessedAt) }),
        tone: 'neutral',
      },
    ];
  });
}
