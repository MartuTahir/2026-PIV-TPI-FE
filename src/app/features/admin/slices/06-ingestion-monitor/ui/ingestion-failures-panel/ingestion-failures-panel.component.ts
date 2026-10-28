import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  model,
  signal,
  untracked,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericDisclosure,
  GenericDrawer,
  GenericEmptyState,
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
  IngestionPage,
  IngestionSourceOverview,
} from '../../data-access/ingestion-monitor.model';
import { IngestionMonitorService } from '../../data-access/ingestion-monitor.service';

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

  /** Start of the period; it moves on every refresh of the page. */
  readonly from = input.required<string>();
  /** Every known source, for the source filter and the count of errors without detail. */
  readonly sources = input.required<IngestionSourceOverview[]>();
  /** Source filter, shared with the sources table and the received events. */
  readonly sourceTeam = model('');

  readonly status = signal<IngestionFailureFilters['status']>('FAILED');
  readonly stage = signal<IngestionFailureFilters['stage']>('');
  readonly page = signal(0);
  readonly selected = signal<IngestionFailure | null>(null);

  // The first page follows the moving period; a later page keeps the period it was opened with,
  // so the rows do not shift under the reader. Changing a filter goes back to the first page.
  private readonly queryFrom = linkedSignal<{ from: string; page: number }, string>({
    source: () => ({ from: this.from(), page: this.page() }),
    computation: (current, previous) =>
      current.page === 0 || previous?.source.page !== current.page ? current.from : previous.value,
  });

  readonly resource = this.service.failuresResource(() => ({
    from: this.queryFrom(),
    page: this.page(),
    filters: {
      sourceTeam: this.sourceTeam(),
      status: this.status(),
      stage: this.stage(),
    },
  }));

  /** Last page that loaded fine: a reload, even a failed one, keeps it on screen. */
  private readonly lastPage = linkedSignal<
    IngestionPage<IngestionFailure> | undefined,
    IngestionPage<IngestionFailure> | undefined
  >({
    source: () => (this.resource.hasValue() ? this.resource.value() : undefined),
    computation: (current, previous) => current ?? previous?.value,
  });

  readonly hasPage = computed(() => this.lastPage() !== undefined);
  readonly reloadFailed = computed(() => this.hasPage() && Boolean(this.resource.error()));
  readonly total = computed(() => this.lastPage()?.totalElements ?? 0);
  readonly pageSize = INGESTION_PAGE_SIZE;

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

  constructor() {
    // A filter changed by another part of the page (the sources table) also starts over.
    effect(() => {
      this.sourceTeam();
      untracked(() => this.page.set(0));
    });
  }

  /** Reloads the current page. */
  reload(): void {
    this.resource.reload();
  }

  protected setSource(value: string): void {
    this.sourceTeam.set(value);
  }

  protected setStatus(value: string): void {
    this.status.set(value as IngestionFailureFilters['status']);
    this.page.set(0);
  }

  protected setStage(value: string): void {
    this.stage.set(value as IngestionFailureFilters['stage']);
    this.page.set(0);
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
