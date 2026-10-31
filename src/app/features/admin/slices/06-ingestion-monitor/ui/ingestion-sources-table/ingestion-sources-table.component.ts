import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericDropdown,
  GenericMenuItem,
  GenericStatusLabel,
  GenericTable,
  GenericTableAction,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  GenericViewToggle,
  Tone,
} from '@2026-p4-fe/ui';

import { formatRelativeTime, RegionalFormatService } from '../../../../../../core/format';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import {
  connectionKey,
  disabledReasonKey,
  errorRatePercent,
  MONITOR_KEY,
  MonitorTone,
  SOURCE_STATUS_GUIDE,
  SOURCE_STATUS_ORDER,
} from '../../data-access/ingestion-guidance';
import { sourceLabel } from '../../data-access/ingestion-labels';
import {
  IngestionSourceOverview,
  IngestionSourceStatus,
} from '../../data-access/ingestion-monitor.model';

/** Action of a source: open the failures or the received events filtered by it. */
export type SourceAction = 'failures' | 'history';

/** How the sources are shown: the kit's view toggle values. */
export type SourcesView = 'cards' | 'list';

/** What the table row and the card of one source show. */
/** Tone of the state badge next to the source name in the cards. */
const BADGE_TONE: Readonly<Record<IngestionSourceStatus, Tone>> = {
  FAILING: 'danger',
  DISCONNECTED: 'gold',
  ACTIVE: 'success',
  IDLE: 'neutral',
  DISABLED: 'neutral',
};

interface SourceView {
  sourceTeam: string;
  name: string;
  statusKind: IngestionSourceStatus;
  status: string;
  tone: MonitorTone;
  badgeTone: Tone;
  statusDetail: string;
  lastEvent: string;
  /** Relative age of the last event; null when the source never sent one. */
  lastEventAge: string | null;
  lastEventExact: string;
  /** Errors over received + errors of the period, as "12,5 %"; null without any. */
  errorRate: string | null;
  processed: number;
  openFailures: number;
  recoveredFailures: number;
  totalDuplicates: number;
}

/**
 * Every known source, the ones that need attention first, as a table or as cards (the kit's view
 * toggle). Each one says what it is, whether it works, when its last event arrived and how many
 * events and errors it had in the period; the menu of each one opens its errors or its events.
 * No technical name (topic, consumer) is shown: the source is named as the admin knows it.
 */
@Component({
  selector: 'app-ingestion-sources-table',
  standalone: true,
  imports: [
    GenericBadge,
    GenericDropdown,
    GenericStatusLabel,
    GenericTable,
    GenericTableCell,
    GenericViewToggle,
    TPipe,
  ],
  templateUrl: './ingestion-sources-table.component.html',
  styleUrl: './ingestion-sources-table.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IngestionSourcesTableComponent {
  private readonly i18n = inject(I18nPort);
  private readonly format = inject(RegionalFormatService);

  readonly sources = input.required<IngestionSourceOverview[]>();
  /** Instant the overview was computed: the relative times are measured from it. */
  readonly generatedAt = input.required<string>();
  /** Source the lists below are filtered by; it is highlighted. */
  readonly selectedTeam = input('');

  readonly sourceAction = output<{ sourceTeam: string; action: SourceAction }>();

  readonly view = signal<SourcesView>('list');

  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const header = (key: string): string => this.i18n.t(`${MONITOR_KEY}.sources.${key}`);
    return [
      { key: 'name', header: header('colSource'), priority: 'primary' },
      { key: 'status', header: header('colStatus'), priority: 'primary' },
      { key: 'lastEvent', header: header('colLastEvent') },
      { key: 'processed', header: header('colProcessed'), align: 'right' },
      { key: 'openFailures', header: header('colOpenFailures'), align: 'right' },
      {
        key: 'recoveredFailures',
        header: header('colRecovered'),
        align: 'right',
        priority: 'secondary',
      },
      {
        key: 'totalDuplicates',
        header: header('colDuplicates'),
        align: 'right',
        priority: 'secondary',
      },
    ];
  });

  readonly menuItems = computed<GenericMenuItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'failures', label: this.i18n.t(`${MONITOR_KEY}.sources.viewFailures`) },
      { id: 'history', label: this.i18n.t(`${MONITOR_KEY}.sources.viewHistory`) },
    ];
  });

  readonly actions = computed<GenericTableAction[]>(() =>
    this.menuItems().map(item => ({ id: item.id, label: item.label })),
  );

  readonly views = computed<SourceView[]>(() => {
    this.i18n.lang();
    const now = Date.parse(this.generatedAt());
    return [...this.sources()]
      .sort((a, b) => SOURCE_STATUS_ORDER[a.status] - SOURCE_STATUS_ORDER[b.status])
      .map(source => {
        const guide = SOURCE_STATUS_GUIDE[source.status];
        const age =
          source.lastEventAt === null
            ? null
            : formatRelativeTime(source.lastEventAt, { locale: this.i18n.locale(), now });
        const total = source.eventsProcessed + source.failures;
        // Same formula as the summary, per source: errors over received + errors of the period.
        const rate = total > 0 ? errorRatePercent(source.failures / total) : null;
        return {
          sourceTeam: source.sourceTeam,
          name: sourceLabel(source.sourceTeam, this.i18n),
          statusKind: source.status,
          status: this.i18n.t(guide.labelKey),
          tone: guide.tone,
          badgeTone: BADGE_TONE[source.status],
          statusDetail: this.statusDetail(source),
          lastEvent: age ?? this.i18n.t(`${MONITOR_KEY}.sources.neverPublished`),
          lastEventAge: age,
          lastEventExact:
            source.lastEventAt === null ? '' : this.format.dateTime(source.lastEventAt),
          errorRate: rate === null ? null : `${this.format.number(rate, '1.0-2')} %`,
          processed: source.eventsProcessed,
          openFailures: source.openFailures,
          recoveredFailures: source.recoveredFailures,
          totalDuplicates: source.totalDuplicates,
        };
      });
  });

  readonly rows = computed<GenericTableRow[]>(() => this.views().map(view => ({ ...view })));

  /** The line under a state: why it is off, why nothing arrives, or what the state means. */
  private statusDetail(source: IngestionSourceOverview): string {
    if (source.status === 'DISABLED' && source.disabledReason !== null) {
      return this.i18n.t(disabledReasonKey(source.disabledReason));
    }
    if (source.status === 'DISCONNECTED' && source.connection !== 'CONNECTED') {
      return this.i18n.t(connectionKey(source.connection));
    }
    return this.i18n.t(SOURCE_STATUS_GUIDE[source.status].descriptionKey);
  }

  protected actionsLabel(name: string): string {
    return this.i18n.t(`${MONITOR_KEY}.sources.actionsOf`, { source: name });
  }

  protected setView(mode: SourcesView): void {
    this.view.set(mode);
  }

  protected run(sourceTeam: string, action: string): void {
    if (action === 'failures' || action === 'history') {
      this.sourceAction.emit({ sourceTeam, action });
    }
  }

  protected onTableAction(row: GenericTableRow, action: string): void {
    this.run(String(row['sourceTeam']), action);
  }
}
