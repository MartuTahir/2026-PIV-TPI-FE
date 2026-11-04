import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  linkedSignal,
  model,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericConfirmModal,
  GenericDateField,
  GenericDrawer,
  GenericDropdown,
  GenericEmptyState,
  GenericMenuItem,
  GenericPagination,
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
import { AnnouncePaginationDirective } from '../../../../../../core/a11y/pagination-announcer.directive';
import { RegionalFormatService } from '../../../../../../core/format';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { ToastService } from '../../../../../../core/services/toast.service';
import { CourseLookupService } from '../../../../data-access/course-lookup.service';
import { eventScope, IngestedEvent } from '../../data-access/ingestion-event.model';
import {
  FAILURE_STATUS_GUIDE,
  MONITOR_KEY,
  reasonGuide,
} from '../../data-access/ingestion-guidance';
import { eventLabel, sourceLabel } from '../../data-access/ingestion-labels';
import {
  INGESTION_PAGE_SIZE,
  INGESTION_PAGE_SIZES,
  IngestionHistoryFilters,
  IngestionPeriodKey,
  IngestionSearch,
  IngestionSort,
  IngestionSourceOverview,
} from '../../data-access/ingestion-monitor.model';
import { IngestionMonitorService } from '../../data-access/ingestion-monitor.service';
import { pageOfQuery, sortOf, stableWindow } from '../../data-access/ingestion-paging';
import { debouncedText, resolveIngestionSearch } from '../../data-access/ingestion-search';

/**
 * Events received in the period, newest first, filtered by source and event. Only the events that
 * were stored are listed, so every row arrived fine: the errors have their own list. A row opens
 * the event in a drawer, in plain words, with its history: the errors of the same event before it
 * arrived fine. No identifier or technical name is shown.
 */
@Component({
  selector: 'app-ingestion-history-panel',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericConfirmModal,
    GenericDateField,
    GenericDrawer,
    GenericDropdown,
    GenericEmptyState,
    GenericPagination,
    GenericSearchField,
    GenericSelect,
    GenericSkeleton,
    GenericStatusLabel,
    GenericTable,
    GenericTableCell,
    OverlayFocusDirective,
    AnnouncePaginationDirective,
    TPipe,
  ],
  templateUrl: './ingestion-history-panel.component.html',
  styleUrl: '../ingestion-failures-panel/ingestion-failures-panel.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IngestionHistoryPanelComponent {
  private readonly i18n = inject(I18nPort);
  private readonly format = inject(RegionalFormatService);
  private readonly service = inject(IngestionMonitorService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly courses = inject(CourseLookupService);

  /** Period chosen by the admin; changing it goes back to the first page. */
  readonly period = input.required<IngestionPeriodKey>();
  /** Start of the period; it moves on every refresh of the page. */
  readonly from = input.required<string>();
  /** End of the period (exclusive); it moves with `from`. */
  readonly to = input.required<string>();
  /** Every known source, for the source filter and the events seen in the period. */
  readonly sources = input.required<IngestionSourceOverview[]>();
  /** Source filter, shared with the sources table and the errors. */
  readonly sourceTeam = model('');

  /** Custom date range filters */
  readonly dateFrom = signal('');
  readonly dateTo = signal('');

  /** Row pending deletion confirmation; null keeps modal closed. */
  readonly eventToDelete = signal<GenericTableRow | null>(null);
  readonly isDeleting = signal(false);

  readonly eventType = signal('');
  /** What the admin types in the search box; the list searches once they stop typing. */
  readonly searchText = signal('');
  private readonly searchQuery = debouncedText(() => this.searchText());
  /** Rows per page chosen by the admin in the pager. */
  readonly pageSize = signal(INGESTION_PAGE_SIZE);
  /** Column chosen with the arrow of its header; the newest event first while none. */
  readonly sort = signal<IngestionSort | undefined>(undefined);

  // Same rule as the errors: a refresh of the sources does not change the search.
  readonly search = computed<IngestionSearch>(
    () => {
      this.i18n.lang();
      return resolveIngestionSearch(this.searchQuery(), this.sources(), this.i18n);
    },
    { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) },
  );

  /**
   * Zero-based page; a new period, filter, search, sort or page size, here or from the sources
   * table, starts over.
   */
  readonly page = linkedSignal({
    source: () => [
      this.period(),
      this.sourceTeam(),
      this.eventType(),
      this.search(),
      this.sort(),
      this.pageSize(),
      this.dateFrom(),
      this.dateTo(),
    ],
    computation: () => 0,
  });

  /** Whether anything narrows the list. */
  readonly hasFilters = computed(
    () =>
      this.searchText() !== '' ||
      this.sourceTeam() !== '' ||
      this.eventType() !== '' ||
      this.dateFrom() !== '' ||
      this.dateTo() !== '',
  );

  private readonly filters = computed<IngestionHistoryFilters>(() => ({
    sourceTeam: this.sourceTeam(),
    eventType: this.eventType(),
    search: this.search(),
  }));

  // Same rules as the errors: the polling moves the window, never the query.
  private readonly queryKey = computed(() =>
    JSON.stringify({
      period: this.period(),
      page: this.page(),
      size: this.pageSize(),
      sort: this.sort(),
      filters: this.filters(),
    }),
  );

  private readonly effectiveFrom = computed(() => {
    const custom = this.dateFrom().trim();
    return custom ? `${custom}T00:00:00Z` : this.from();
  });

  private readonly effectiveTo = computed(() => {
    const custom = this.dateTo().trim();
    return custom ? `${custom}T23:59:59Z` : this.to();
  });

  private readonly window = stableWindow(
    () => ({ from: this.effectiveFrom(), to: this.effectiveTo() }),
    () => this.page(),
  );

  readonly resource = this.service.historyResource(() => ({
    ...this.window(),
    page: this.page(),
    size: this.pageSize(),
    sort: this.sort(),
    filters: this.filters(),
  }));

  /** Row of the event open in the drawer; empty while closed. Another query closes it. */
  readonly selectedId = linkedSignal<string, string>({
    source: () => this.queryKey(),
    computation: () => '',
  });

  readonly detailResource = this.service.eventDetailResource(() => this.selectedId());

  private readonly lastPage = pageOfQuery(
    () => this.queryKey(),
    () => (this.resource.hasValue() ? this.resource.value() : undefined),
  );

  readonly hasPage = computed(() => this.lastPage() !== undefined);
  readonly reloadFailed = computed(() => this.hasPage() && Boolean(this.resource.error()));
  readonly total = computed(() => this.lastPage()?.totalElements ?? 0);
  readonly pageSizes = [...INGESTION_PAGE_SIZES];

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

  /** Events seen in the period, of the filtered source or of every source, by their name. */
  readonly typeOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    const types = new Set<string>();
    for (const source of this.sources()) {
      if (this.sourceTeam() === '' || source.sourceTeam === this.sourceTeam()) {
        source.eventTypes.forEach(count => types.add(count.eventType));
      }
    }
    if (this.eventType() !== '') {
      types.add(this.eventType());
    }
    return [
      { value: '', label: this.i18n.t(`${MONITOR_KEY}.filters.allTypes`) },
      ...[...types]
        .map(type => ({ value: type, label: eventLabel(type, this.i18n) }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    ];
  });

  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const header = (key: string): string => this.i18n.t(`${MONITOR_KEY}.history.${key}`);
    // The keys are the backend's columns: the arrow of a header sorts the whole list by it. The
    // scope is a course name only this screen knows, so it has no arrow.
    return [
      { key: 'receivedAt', header: header('colReceivedAt'), priority: 'primary', sortable: true },
      { key: 'sourceTeam', header: header('colSource'), sortable: true },
      { key: 'eventType', header: header('colEventType'), priority: 'primary', sortable: true },
      { key: 'scope', header: header('colScope'), priority: 'secondary' },
      { key: 'actions', header: '', align: 'right', width: '1%' },
    ];
  });

  // Same as the errors: each sortable cell holds what the backend sorts by, its template the words.
  readonly rows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    const names = this.courses.names();
    return (this.lastPage()?.content ?? []).map((event, index) => ({
      id: event.id ?? `row-${index}`,
      receivedAt: event.receivedAt,
      receivedAtLabel: this.format.dateTime(event.receivedAt),
      sourceTeam: event.sourceTeam,
      sourceLabel: sourceLabel(event.sourceTeam, this.i18n),
      eventType: event.eventType,
      eventLabel: eventLabel(event.eventType, this.i18n),
      scopeKind: eventScope(event),
      scope: this.scopeText(event, names),
    }));
  });

  /** What the drawer says of the open event, once its detail loaded. */
  readonly detail = computed(() => {
    this.i18n.lang();
    const loaded = this.detailResource.hasValue() ? this.detailResource.value() : undefined;
    if (loaded?.event.id !== this.selectedId()) {
      return null;
    }
    const event = loaded.event;
    return {
      title: eventLabel(event.eventType, this.i18n),
      subtitle: `${sourceLabel(event.sourceTeam, this.i18n)} · ${this.format.dateTime(event.receivedAt)}`,
      source: sourceLabel(event.sourceTeam, this.i18n),
      eventType: eventLabel(event.eventType, this.i18n),
      receivedAt: this.format.dateTime(event.receivedAt),
      occurredAt: this.format.dateTime(event.occurredAt),
      scope: this.scopeText(event, this.courses.names()),
      failures: loaded.failures.map(failure => ({
        id: failure.id,
        reason: this.i18n.t(`${MONITOR_KEY}.history.traceFailed`, {
          reason: this.i18n.t(reasonGuide(failure.reasonCode).labelKey),
        }),
        failedAt: this.format.dateTime(failure.failedAt),
        status: this.i18n.t(FAILURE_STATUS_GUIDE[failure.status].labelKey),
        tone: FAILURE_STATUS_GUIDE[failure.status].tone,
      })),
    };
  });

  constructor() {
    effect(() => {
      this.sourceTeam();
      untracked(() => this.eventType.set(''));
    });
    // A course is shown by its name: ask for the courses of the page once it loaded.
    effect(() => {
      const ids = new Set<string>();
      for (const event of this.lastPage()?.content ?? []) {
        const courseId = (event.courseId ?? '').trim();
        if (eventScope(event) === 'COURSE' && courseId !== '') {
          ids.add(courseId);
        }
      }
      if (ids.size > 0) {
        untracked(() => this.courses.request(ids));
      }
    });
  }

  /** Reloads the current page. */
  reload(): void {
    this.resource.reload();
  }

  protected setSource(value: string): void {
    this.sourceTeam.set(value);
  }

  protected setType(value: string): void {
    this.eventType.set(value);
  }

  protected setPageSize(size: number): void {
    this.pageSize.set(size || INGESTION_PAGE_SIZE);
  }

  protected setSort(event: { key: string; direction: 'asc' | 'desc' }): void {
    this.sort.set(sortOf(event));
  }

  /** Back to every event of every source, no search. */
  protected clearFilters(): void {
    this.searchText.set('');
    this.sourceTeam.set('');
    this.eventType.set('');
    this.dateFrom.set('');
    this.dateTo.set('');
  }

  protected setDateFrom(value: string): void {
    this.dateFrom.set(value);
  }

  protected setDateTo(value: string): void {
    this.dateTo.set(value);
  }

  readonly rowMenuItems = computed<GenericMenuItem[]>(() => {
    this.i18n.lang();
    return [
      {
        id: 'delete',
        label: this.i18n.t(`${MONITOR_KEY}.actions.deleteRow`),
        danger: true,
      },
    ];
  });

  protected actionsLabel(row: GenericTableRow): string {
    return this.i18n.t('admin.backoffice.ingestion.monitor.history.rowActionsAria', {
      name: String(row['eventLabel'] ?? row['eventType'] ?? row['id']),
    });
  }

  runRowAction(row: GenericTableRow, actionId: string): void {
    if (actionId === 'delete') {
      this.promptDelete(row);
    }
  }

  promptDelete(row: GenericTableRow, event?: Event): void {
    event?.stopPropagation();
    this.eventToDelete.set(row);
  }

  cancelDelete(): void {
    if (this.isDeleting()) return;
    this.eventToDelete.set(null);
  }

  confirmDelete(): void {
    const row = this.eventToDelete();
    if (!row || this.isDeleting()) return;
    const id = String(row['id']);
    this.isDeleting.set(true);
    this.service
      .deleteEvent(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.isDeleting.set(false);
          this.eventToDelete.set(null);
          this.toast.success(
            this.i18n.t('admin.backoffice.ingestion.monitor.actions.deleteSuccess'),
          );
          this.reload();
        },
        error: () => {
          this.isDeleting.set(false);
          this.toast.error(this.i18n.t('admin.backoffice.ingestion.monitor.actions.deleteError'));
        },
      });
  }

  protected open(row: GenericTableRow): void {
    const id = String(row['id']);
    // A backend without the row id (before V57) cannot open the detail of an event.
    this.selectedId.set(id.startsWith('row-') ? '' : id);
  }

  protected close(): void {
    this.selectedId.set('');
  }

  // The course name, or "Curso sin nombre": never a piece of the id.
  private scopeText(event: IngestedEvent, names: ReadonlyMap<string, string>): string {
    switch (eventScope(event)) {
      case 'PLATFORM':
        return this.i18n.t('admin.backoffice.ingestion.scopePlatform');
      case 'COURSE':
        return (
          names.get((event.courseId ?? '').trim()) ??
          this.i18n.t(`${MONITOR_KEY}.history.unnamedCourse`)
        );
      default:
        return this.i18n.t('admin.backoffice.ingestion.scopeUnknown');
    }
  }
}
