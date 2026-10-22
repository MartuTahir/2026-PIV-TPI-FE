import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';

import {
  GenericButton,
  GenericEmptyState,
  GenericPagination,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../../../core/format';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { ManualAlert } from '../../data-access/alerts.models';

/** i18n prefix of the list texts. */
const KEYS = 'admin.alerts.manual.list';

/** Rows per page, as the other admin lists. */
export const MANUAL_ALERTS_PAGE_SIZE = 10;

/**
 * Manual alerts already sent (#11865), newest first. A table only: the alerts are compared by
 * course, date and reach, not browsed as cards (ui-standardization §13, decision 8). Each row says
 * who wrote it and how many students it reached, by name and never by id.
 */
@Component({
  selector: 'app-manual-alerts-list',
  standalone: true,
  imports: [
    GenericButton,
    GenericEmptyState,
    GenericPagination,
    GenericTable,
    GenericTableCell,
    TPipe,
  ],
  templateUrl: './manual-alerts-list.component.html',
  styleUrl: './manual-alerts-list.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ManualAlertsListComponent {
  private readonly i18n = inject(I18nPort);
  private readonly format = inject(RegionalFormatService);

  /** Manual alerts, newest first as the backend sends them. */
  readonly alerts = input<ManualAlert[]>([]);

  /** Course names by id. */
  readonly courseNames = input<ReadonlyMap<string, string>>(new Map());

  /** Author names by user id. */
  readonly authorNames = input<ReadonlyMap<string, string>>(new Map());

  /** "Nueva alerta" from the empty state. */
  readonly create = output<void>();

  readonly pageSize = MANUAL_ALERTS_PAGE_SIZE;

  /** Zero-based page; a new list keeps the page while it still exists. */
  readonly page = linkedSignal<number, number>({
    source: () => this.alerts().length,
    computation: (total, previous) =>
      Math.min(previous?.value ?? 0, Math.max(0, Math.ceil(total / this.pageSize) - 1)),
  });

  readonly visible = computed(() =>
    this.alerts().slice(this.page() * this.pageSize, (this.page() + 1) * this.pageSize),
  );

  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const header = (column: string): string => this.i18n.t(`${KEYS}.columns.${column}`);
    return [
      { key: 'title', header: header('title') },
      { key: 'course', header: header('course') },
      { key: 'recipients', header: header('recipients'), priority: 'secondary' },
      { key: 'notices', header: header('notices'), align: 'right' },
      { key: 'sentAt', header: header('sentAt') },
      { key: 'author', header: header('author'), priority: 'secondary' },
    ];
  });

  readonly rows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    return this.visible().map(alert => ({
      id: alert.id,
      title: alert.title,
      message: alert.message,
      course: this.courseNames().get(alert.courseId) ?? this.i18n.t(`${KEYS}.unnamedCourse`),
      recipients: this.i18n.t(
        `${KEYS}.recipients.${alert.recipients === 'SELECTED' ? 'selected' : 'allCourse'}`,
      ),
      notices: this.i18n.t(
        `${KEYS}.${alert.noticesCount === 1 ? 'noticesCountOne' : 'noticesCount'}`,
        {
          count: alert.noticesCount,
        },
      ),
      sentAt: this.format.dateTime(alert.createdAt),
      author: this.authorNames().get(alert.createdBy) ?? this.i18n.t(`${KEYS}.unnamedAuthor`),
    }));
  });
}
