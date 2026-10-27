import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  GenericBadge,
  GenericButtonStyle,
  GenericCard,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../core/i18n';

/** One flagged attempt of the integrity queue, with its texts already worked out by the page. */
export interface IntegrityReviewRow {
  readonly evaluationId: string;
  readonly challenge: string;
  readonly attempt: string;
  /** The student's name, or null when the back could not resolve it. */
  readonly student: string | null;
  readonly openAlerts: string;
  readonly flaggedQuestions: string;
  readonly submittedAt: string;
  readonly submittedLabel: string;
  /** Accessible name of the link to the attempt ("Revisar intento: Ana Pérez"). */
  readonly reviewLabel: string;
}

/**
 * The integrity queue as a table, the list view of the queue (`list-views` skill). Paging happens on
 * the server, so the table neither searches nor sorts: it lays out the attempts of the current page.
 *
 * Presentational (AGENTS.md §2): it receives the rows and links each one to its detail.
 */
@Component({
  selector: 'app-integrity-review-table',
  imports: [
    RouterLink,
    GenericBadge,
    GenericButtonStyle,
    GenericCard,
    GenericTable,
    GenericTableCell,
    TPipe,
  ],
  templateUrl: './integrity-review-table.component.html',
  styleUrl: './integrity-review-table.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IntegrityReviewTableComponent {
  private readonly i18n = inject(I18nPort);

  readonly items = input.required<readonly IntegrityReviewRow[]>();
  /** Accessible name of the table. */
  readonly caption = input('');

  /** Rows the table lays out before it would paginate on its own: the server already paged them. */
  protected readonly rowsPerScreen = 1000;

  protected readonly columns = computed((): GenericTableColumn[] => {
    this.i18n.lang();
    const header = (key: string): string => this.i18n.t(`integrity.table.${key}`);
    return [
      { key: 'challenge', header: header('challenge') },
      { key: 'attempt', header: header('attempt'), width: '120px' },
      { key: 'student', header: header('student'), width: '200px' },
      { key: 'openAlerts', header: header('alerts'), width: '170px' },
      {
        key: 'flaggedQuestions',
        header: header('questions'),
        width: '180px',
        priority: 'secondary',
      },
      { key: 'submittedAt', header: header('submittedAt'), width: '190px', priority: 'secondary' },
      { key: 'action', header: header('action'), width: '160px', align: 'right' },
    ];
  });

  protected readonly rows = computed((): GenericTableRow[] =>
    this.items().map(item => ({ ...item })),
  );
}
