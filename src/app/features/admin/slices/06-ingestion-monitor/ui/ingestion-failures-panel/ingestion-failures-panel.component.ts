import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  model,
  signal,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericDisclosure,
  GenericDrawer,
  GenericEmptyState,
  GenericSearchField,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericStatusLabel,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../../core/a11y/overlay-focus.directive';
import { RegionalFormatService } from '../../../../../../core/format';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import {
  FAILURE_STATUS_GUIDE,
  MONITOR_KEY,
  reasonGuide,
  stageKey,
} from '../../data-access/ingestion-guidance';
import { eventLabel, sourceLabel } from '../../data-access/ingestion-labels';
import {
  INGESTION_PAGE_SIZE,
  IngestionFailure,
  IngestionFailureFilters,
  IngestionFailureStage,
  IngestionPeriodKey,
  IngestionSearch,
  IngestionSourceOverview,
} from '../../data-access/ingestion-monitor.model';
import { IngestionMonitorService } from '../../data-access/ingestion-monitor.service';
import { pageOfQuery, pageSizeOptions, stableWindow } from '../../data-access/ingestion-paging';
import { debouncedText, resolveIngestionSearch } from '../../data-access/ingestion-search';

/**
 * Errors of the period (backend V57), in words the admin understands: when, which source, which
 * event, what happened and whether it is resolved. The list opens on the unresolved ones. A row
 * opens a drawer that explains what happened and what to do; the technical detail (system message,
 * where the message is in Kafka, whether a copy was kept) is folded at the end, for the team that
 * investigates. No identifier is shown. Errors from before V57 have no row: the screen says how
 * many there are instead of inventing their detail.
 */
@Component({
  selector: 'app-ingestion-failures-panel',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericDisclosure,
    GenericDrawer,
    GenericEmptyState,
    GenericSearchField,
    GenericSelect,
    GenericSkeleton,
    GenericStatusLabel,
    GenericTable,
    GenericTableCell,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './ingestion-failures-panel.component.html',
  styleUrl: './ingestion-failures-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IngestionFailuresPanelComponent {
  private readonly i18n = inject(I18nPort);
  private readonly format = inject(RegionalFormatService);
  private readonly service = inject(IngestionMonitorService);

  /** Period chosen by the admin; changing it goes back to the first page. */
  readonly period = input.required<IngestionPeriodKey>();
  /** Start of the period; it moves on every refresh of the page. */
  readonly from = input.required<string>();
  /** End of the period (exclusive); it moves with `from`. */
  readonly to = input.required<string>();
  /** Every known source, for the source filter and the count of errors without detail. */
  readonly sources = input.required<IngestionSourceOverview[]>();
  /** Source filter, shared with the sources table and the received events. */
  readonly sourceTeam = model('');

  readonly status = signal<IngestionFailureFilters['status']>('FAILED');
  readonly stage = signal<IngestionFailureFilters['stage']>('');
  /** What the admin types in the search box; the list searches once they stop typing. */
  readonly searchText = signal('');
  private readonly searchQuery = debouncedText(() => this.searchText());
  /** Rows per page chosen by the admin. */
  readonly pageSize = signal(INGESTION_PAGE_SIZE);

  // The sources come back on every refresh: the search only changes when what it resolves to does,
  // so a later page is not asked again nor sent back to the first one.
  readonly search = computed<IngestionSearch>(
    () => {
      this.i18n.lang();
      return resolveIngestionSearch(this.searchQuery(), this.sources(), this.i18n);
    },
    { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) },
  );

  /** Zero-based page; a new period, filter, search or page size, here or from the sources table, starts over. */
  readonly page = linkedSignal({
    source: () => [
      this.period(),
      this.sourceTeam(),
      this.status(),
      this.stage(),
      this.search(),
      this.pageSize(),
    ],
    computation: () => 0,
  });

  private readonly filters = computed<IngestionFailureFilters>(() => ({
    sourceTeam: this.sourceTeam(),
    status: this.status(),
    stage: this.stage(),
    search: this.search(),
  }));

  /** What the list shows: the polling moves the window, never the query. */
  private readonly queryKey = computed(() =>
    JSON.stringify({
      period: this.period(),
      page: this.page(),
      size: this.pageSize(),
      filters: this.filters(),
    }),
  );

  private readonly window = stableWindow(
    () => ({ from: this.from(), to: this.to() }),
    () => this.page(),
  );

  readonly resource = this.service.failuresResource(() => ({
    ...this.window(),
    page: this.page(),
    size: this.pageSize(),
    filters: this.filters(),
  }));

  /** Last page of this query that loaded fine: a reload, even a failed one, keeps it on screen. */
  private readonly lastPage = pageOfQuery(
    () => this.queryKey(),
    () => (this.resource.hasValue() ? this.resource.value() : undefined),
  );

  /** Error open in the drawer; another query closes it. */
  readonly selected = linkedSignal<string, IngestionFailure | null>({
    source: () => this.queryKey(),
    computation: () => null,
  });

  readonly hasPage = computed(() => this.lastPage() !== undefined);
  readonly reloadFailed = computed(() => this.hasPage() && Boolean(this.resource.error()));
  readonly total = computed(() => this.lastPage()?.totalElements ?? 0);
  readonly pageSizeOptions = pageSizeOptions();

  /** Errors counted before V57, of the filtered source or of every source. */
  readonly withoutDetail = computed(() =>
    this.sources()
      .filter(source => this.sourceTeam() === '' || source.sourceTeam === this.sourceTeam())
      .reduce((sum, source) => sum + source.deadLetteredWithoutDetail, 0),
  );

  readonly sourceOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: '', label: this.i18n.t(`${MONITOR_KEY}.filters.allSources`) },
      ...this.sources().map(source => ({
        value: source.sourceTeam,
        label: sourceLabel(source.sourceTeam, this.i18n),
      })),
    ];
  });

  readonly statusOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      { value: 'FAILED', label: this.i18n.t(`${MONITOR_KEY}.filters.statusOpen`) },
      { value: 'RECOVERED', label: this.i18n.t(`${MONITOR_KEY}.filters.statusRecovered`) },
      { value: '', label: this.i18n.t(`${MONITOR_KEY}.filters.statusAll`) },
    ];
  });

  readonly stageOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    const stages: IngestionFailureStage[] = ['ENVELOPE', 'PAYLOAD', 'PROCESSING'];
    return [
      { value: '', label: this.i18n.t(`${MONITOR_KEY}.filters.allStages`) },
      ...stages.map(stage => ({ value: stage, label: this.i18n.t(stageKey(stage)) })),
    ];
  });

  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const header = (key: string): string => this.i18n.t(`${MONITOR_KEY}.failures.${key}`);
    return [
      { key: 'failedAt', header: header('colFailedAt'), priority: 'primary' },
      { key: 'source', header: header('colSource') },
      { key: 'eventType', header: header('colEventType') },
      { key: 'reason', header: header('colReason'), priority: 'primary' },
      { key: 'status', header: header('colStatus'), priority: 'primary' },
    ];
  });

  readonly rows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    return (this.lastPage()?.content ?? []).map(failure => ({
      id: failure.id,
      failedAt: this.format.dateTime(failure.failedAt),
      source: sourceLabel(failure.sourceTeam, this.i18n),
      eventType: this.eventName(failure),
      reason: this.i18n.t(reasonGuide(failure.reasonCode).labelKey),
      status: this.i18n.t(FAILURE_STATUS_GUIDE[failure.status].labelKey),
      tone: FAILURE_STATUS_GUIDE[failure.status].tone,
    }));
  });

  /** What the drawer says of the open error: plain words first, the technical part folded. */
  readonly detail = computed(() => {
    this.i18n.lang();
    const failure = this.selected();
    if (failure === null) {
      return null;
    }
    const guide = reasonGuide(failure.reasonCode);
    const status = FAILURE_STATUS_GUIDE[failure.status];
    const source = sourceLabel(failure.sourceTeam, this.i18n);
    return {
      failure,
      title: this.i18n.t(guide.labelKey),
      subtitle: `${source} · ${this.format.dateTime(failure.failedAt)}`,
      cause: this.i18n.t(guide.causeKey),
      causeKnown: guide.causeKnown,
      action: this.i18n.t(guide.actionKey, { source }),
      status: this.i18n.t(status.labelKey),
      tone: status.tone,
      source,
      eventType: this.eventName(failure),
      problem: this.i18n.t(stageKey(failure.stage)),
      failedAt: this.format.dateTime(failure.failedAt),
      recoveredAt: failure.recoveredAt === null ? null : this.format.dateTime(failure.recoveredAt),
      // Only a processing error is retried: one attempt says nothing to the admin.
      attempts:
        failure.attempts > 1
          ? this.i18n.t(`${MONITOR_KEY}.failures.attempts`, { attempts: failure.attempts })
          : null,
      location: this.i18n.t(`${MONITOR_KEY}.failures.techLocationValue`, {
        topic: failure.topic,
        partition: failure.partition,
        offset: failure.offset,
      }),
      copy: failure.deadLettered
        ? this.i18n.t(`${MONITOR_KEY}.failures.copyYes`, { topic: `${failure.topic}.DLT` })
        : this.i18n.t(`${MONITOR_KEY}.failures.copyNo`),
    };
  });

  /** Reloads the current page. */
  reload(): void {
    this.resource.reload();
  }

  protected setSource(value: string): void {
    this.sourceTeam.set(value);
  }

  protected setStatus(value: string): void {
    this.status.set(value as IngestionFailureFilters['status']);
  }

  protected setStage(value: string): void {
    this.stage.set(value as IngestionFailureFilters['stage']);
  }

  protected setPageSize(value: string): void {
    this.pageSize.set(Number(value) || INGESTION_PAGE_SIZE);
  }

  protected open(row: GenericTableRow): void {
    const failure = this.lastPage()?.content.find(item => item.id === row['id']) ?? null;
    this.selected.set(failure);
  }

  protected close(): void {
    this.selected.set(null);
  }

  /** The event by its name; one whose message could not be read is "Desconocido". */
  private eventName(failure: IngestionFailure): string {
    return failure.eventType === null
      ? this.i18n.t(`${MONITOR_KEY}.failures.unknownType`)
      : eventLabel(failure.eventType, this.i18n);
  }
}
