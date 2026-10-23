import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCard,
  GenericEmptyState,
  GenericInput,
  GenericPagination,
  GenericSegmented,
  GenericSegmentedOption,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../../../core/format';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { CoursePickerComponent } from '../../../../ui/course-picker/course-picker.component';

import {
  ALERT_INDICATOR_LABELS,
  ALERT_INDICATOR_UNITS,
  Alert,
  AlertStatus,
} from '../../data-access/alerts.models';
import { formatAlertDescription } from '../../data-access/alerts-formatter';

/** i18n prefix of the list texts. */
const LIST_KEYS = 'admin.alerts.list';

/** Value of the course filter for the alerts that belong to no course (the whole platform). */
export const PLATFORM_ONLY = '__platform__';

/** Value of the status filter that shows every alert. */
export const ALL_STATUSES = 'ALL';

/** Status filter of the toolbar: every alert, or only the active or the inactive ones. */
export type AlertStatusFilter = typeof ALL_STATUSES | AlertStatus;

/** Where the chosen view of this screen is remembered (`list-views` §1). */
export const ALERTS_VIEW_KEY = 'tpi.view.admin.alerts';

/** Alerts per page: cards are taller than rows, so a page of cards holds fewer. */
export const CARDS_PAGE_SIZE = 6;
export const LIST_PAGE_SIZE = 10;

/** The view this screen was left in; cards by default, as HU23 CA1 asks for a grid of cards. */
function savedView(): ViewMode {
  try {
    return localStorage.getItem(ALERTS_VIEW_KEY) === 'list' ? 'list' : 'cards';
  } catch {
    return 'cards';
  }
}

/** Lower case and without accents, so "reprobacion" finds "reprobación". */
function searchable(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

/** What the toolbar narrows the list by; a change of any of them goes back to the first page. */
interface AlertFilters {
  readonly query: string;
  readonly course: string;
  readonly status: AlertStatusFilter;
}

/**
 * The alerts of the monitoring screen (S3-29 / HU23), as cards or as a table (`list-views`),
 * paged on the client: `GET /reports/alerts` answers the whole, bounded list.
 *
 * The search looks at what the admin reads (the indicator's name, the course's name and the
 * friendly description), never at codes or ids. An alert is Activa (green) while its threshold
 * is breached and Inactiva (red) once the backend closed it; there is no manual resolution. Only
 * an alert of a course can be notified: a global one has no students to notify.
 */
@Component({
  selector: 'app-active-alerts-list',
  standalone: true,
  imports: [
    CoursePickerComponent,
    GenericBadge,
    GenericButton,
    GenericCard,
    GenericEmptyState,
    GenericInput,
    GenericPagination,
    GenericSegmented,
    GenericTable,
    GenericTableCell,
    GenericViewToggle,
    TPipe,
  ],
  templateUrl: './active-alerts-list.component.html',
  styleUrl: './active-alerts-list.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ActiveAlertsListComponent {
  private readonly i18n = inject(I18nPort);
  private readonly format = inject(RegionalFormatService);

  /** Internal alerts list. */
  readonly alerts = input<Alert[]>([]);

  /** Names of the courses by id: a course is shown and searched by its name, never by its id. */
  readonly courseNames = input<ReadonlyMap<string, string>>(new Map());

  /** Emitted when a teacher or administrator clicks "Notificar Alumnos" on an alert (HU23 / S3-30). */
  readonly notify = output<Alert>();

  /** Search over the indicator, the course and the description. */
  readonly searchName = signal('');

  /** Course picked in the filter: empty for every course, {@link PLATFORM_ONLY}, or a course id. */
  readonly courseFilter = signal('');

  /** Status picked in the filter. */
  readonly statusFilter = signal<AlertStatusFilter>(ALL_STATUSES);

  /** Cards or table, remembered for this screen. */
  readonly mode = signal<ViewMode>(savedView());

  readonly pageSize = computed(() => (this.mode() === 'cards' ? CARDS_PAGE_SIZE : LIST_PAGE_SIZE));

  /** Courses that have alerts: the only ones the filter offers. */
  readonly courseIds = computed(() => [
    ...new Set(this.alerts().flatMap(alert => (alert.courseId ? [alert.courseId] : []))),
  ]);

  /** "Only the platform" is offered when some alert belongs to no course. */
  readonly platformOption = computed(() => {
    this.i18n.lang();
    return this.alerts().some(alert => !alert.courseId)
      ? [{ value: PLATFORM_ONLY, label: this.i18n.t('admin.courseCatalog.platformOnly') }]
      : [];
  });

  /** Texts of the course filter, in the active language. */
  readonly filterTexts = computed(() => {
    this.i18n.lang();
    return {
      label: this.i18n.t('admin.courseCatalog.filterLabel'),
      all: this.i18n.t('admin.courseCatalog.allCourses'),
    };
  });

  /** Options of the status filter. */
  readonly statusOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return [
      { value: ALL_STATUSES, label: this.i18n.t(`${LIST_KEYS}.status.all`) },
      { value: 'ACTIVE', label: this.i18n.t(`${LIST_KEYS}.status.activeMany`) },
      { value: 'RESOLVED', label: this.i18n.t(`${LIST_KEYS}.status.inactiveMany`) },
    ];
  });

  private readonly filters = computed<AlertFilters>(() => ({
    query: searchable(this.searchName().trim()),
    course: this.courseFilter(),
    status: this.statusFilter(),
  }));

  /** Whether any filter is narrowing the list. */
  readonly hasFilters = computed(() => {
    const { query, course, status } = this.filters();
    return query !== '' || course !== '' || status !== ALL_STATUSES;
  });

  /**
   * Alerts matching the search, the course and the status. The active ones come first, in cards and
   * in the table alike, so an inactive alert never pushes an active one to a later page; within each
   * status the order the backend sent them is kept.
   */
  readonly filteredAlerts = computed(() => {
    this.i18n.lang();
    const { query, course, status } = this.filters();
    return this.alerts()
      .filter(alert => {
        const matchesCourse =
          !course || (course === PLATFORM_ONLY ? !alert.courseId : alert.courseId === course);
        const matchesStatus = status === ALL_STATUSES || alert.status === status;
        return matchesCourse && matchesStatus && (!query || this.searchText(alert).includes(query));
      })
      .sort((a, b) => activeFirst(a) - activeFirst(b));
  });

  readonly total = computed(() => this.filteredAlerts().length);

  /**
   * Zero-based page. A new filter goes back to the first page. A refresh of the list (the page
   * reads it again every few seconds) or a change of view keeps the first visible alert on screen,
   * clamped to the last page, so the admin is never sent back to page 1 while reading.
   */
  readonly page = linkedSignal<{ filters: AlertFilters; total: number; size: number }, number>({
    source: () => ({ filters: this.filters(), total: this.total(), size: this.pageSize() }),
    computation: ({ filters, total, size }, previous) => {
      if (!previous || !sameFilters(previous.source.filters, filters)) {
        return 0;
      }
      const firstVisible = previous.value * previous.source.size;
      return Math.min(Math.floor(firstVisible / size), Math.max(0, Math.ceil(total / size) - 1));
    },
  });

  /** Alerts of the page on screen. */
  readonly visible = computed(() =>
    this.filteredAlerts().slice(this.page() * this.pageSize(), (this.page() + 1) * this.pageSize()),
  );

  /** "Mostrando 1–6 de 14 alertas", announced when the filters or the page change. */
  readonly rangeLabel = computed(() => {
    this.i18n.lang();
    const total = this.total();
    if (total === 0) {
      return this.i18n.t(`${LIST_KEYS}.filteredTitle`);
    }
    const from = this.page() * this.pageSize() + 1;
    const to = Math.min(total, from + this.pageSize() - 1);
    return this.i18n.t(`${LIST_KEYS}.range`, { from, to, total });
  });

  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const header = (column: string): string => this.i18n.t(`${LIST_KEYS}.columns.${column}`);
    return [
      { key: 'indicator', header: header('indicator') },
      { key: 'course', header: header('course') },
      { key: 'status', header: header('status') },
      { key: 'value', header: header('value') },
      { key: 'triggeredAt', header: header('triggeredAt') },
      { key: 'notification', header: header('notification') },
    ];
  });

  /** Table rows of the page on screen: the same data the cards show. */
  readonly rows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    return this.visible().map(alert => ({
      id: alert.id,
      indicator: this.getIndicatorLabel(alert),
      course: this.courseLabel(alert),
      status: this.statusLabel(alert),
      value: this.formatValue(alert),
      triggeredAt: this.dateTime(alert.triggeredAt),
      notification: alert.notifiedAt ? this.notifiedLabel(alert) : '',
    }));
  });

  /** The alert behind a table row, for its status badge and its notify action. */
  alertOf(row: GenericTableRow): Alert | undefined {
    return this.visible().find(alert => alert.id === row['id']);
  }

  setMode(mode: ViewMode): void {
    this.mode.set(mode);
    try {
      localStorage.setItem(ALERTS_VIEW_KEY, mode);
    } catch {
      // The preference is a convenience: without storage the default view is used.
    }
  }

  setStatusFilter(value: string): void {
    this.statusFilter.set(value === 'ACTIVE' || value === 'RESOLVED' ? value : ALL_STATUSES);
  }

  clearFilters(): void {
    this.searchName.set('');
    this.courseFilter.set('');
    this.statusFilter.set(ALL_STATUSES);
  }

  /** Only an active alert of a course, not notified yet, offers "Notificar Alumnos". */
  canNotify(alert: Alert): boolean {
    return alert.status === 'ACTIVE' && !!alert.courseId && !alert.notifiedAt;
  }

  /** An active global alert: it has no students, so the card says why it offers no notice. */
  isGlobalActive(alert: Alert): boolean {
    return alert.status === 'ACTIVE' && !alert.courseId && !alert.notifiedAt;
  }

  /** What the card says about the course of an alert: its name, or "Global" with no course. */
  courseLabel(alert: Alert): string {
    if (!alert.courseId) {
      return this.i18n.t(`${LIST_KEYS}.global`);
    }
    return this.courseNames().get(alert.courseId) ?? this.i18n.t(`${LIST_KEYS}.unnamedCourse`);
  }

  /** Activa while the threshold is breached; Inactiva once the backend closed the alert. */
  statusLabel(alert: Alert): string {
    return this.i18n.t(`${LIST_KEYS}.status.${alert.status === 'ACTIVE' ? 'active' : 'inactive'}`);
  }

  /** Green for an active alert, red for an inactive one, always with its text. */
  statusTone(alert: Alert): 'success' | 'danger' {
    return alert.status === 'ACTIVE' ? 'success' : 'danger';
  }

  /** "Notificación enviada el 20/10/2026 a las 14:30", in the SYS-03 format. */
  notifiedLabel(alert: Alert): string {
    const at = alert.notifiedAt ?? '';
    return this.i18n.t(`${LIST_KEYS}.notified`, {
      date: this.format.date(at),
      time: this.format.time(at),
    });
  }

  dateTime(value: string | null | undefined): string {
    return this.format.dateTime(value ?? '');
  }

  /**
   * Resolves the human-readable label in Spanish for the breached indicator.
   */
  getIndicatorLabel(alert: Alert): string {
    return ALERT_INDICATOR_LABELS[alert.indicator] ?? alert.indicator;
  }

  /**
   * Formats the current breach metric value with appropriate unit.
   */
  formatValue(alert: Alert): string {
    const unit = ALERT_INDICATOR_UNITS[alert.indicator] ?? '';
    return unit ? `${alert.currentValue} ${unit}` : `${alert.currentValue}`;
  }

  /**
   * Translates and formats the technical alert details into a friendly Spanish description.
   */
  getAlertDescription(alert: Alert): string {
    return formatAlertDescription(alert);
  }

  /** Everything the admin reads about an alert, as the search compares it. */
  private searchText(alert: Alert): string {
    const description = alert.details ? this.getAlertDescription(alert) : '';
    return searchable(
      [this.getIndicatorLabel(alert), this.courseLabel(alert), description].join(' '),
    );
  }
}

/** Sort key that puts active alerts before inactive ones; `sort` is stable, so ties keep their order. */
function activeFirst(alert: Alert): number {
  return alert.status === 'ACTIVE' ? 0 : 1;
}

/** Two filter states are the same when every filter holds the same value. */
function sameFilters(a: AlertFilters, b: AlertFilters): boolean {
  return a.query === b.query && a.course === b.course && a.status === b.status;
}
