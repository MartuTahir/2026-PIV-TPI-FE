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
import { CorrectionGroupCard } from '../correction-group-card/correction-group-card.component';

/**
 * The challenges of the correction queue as a table, the list view of the queue (`list-views` skill).
 * Same data and the same way in as the cards.
 *
 * Presentational (AGENTS.md §2): the page works out every text and passes the groups in.
 */
@Component({
  selector: 'app-correction-group-table',
  imports: [
    RouterLink,
    GenericBadge,
    GenericButtonStyle,
    GenericCard,
    GenericTable,
    GenericTableCell,
    TPipe,
  ],
  templateUrl: './correction-group-table.component.html',
  styleUrl: './correction-group-table.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CorrectionGroupTableComponent {
  private readonly i18n = inject(I18nPort);

  readonly groups = input.required<readonly CorrectionGroupCard[]>();
  /** Accessible name of the table. */
  readonly caption = input('');

  /** The table lays out every group: the queue is not paged. */
  protected readonly rowsPerScreen = 1000;

  protected readonly columns = computed((): GenericTableColumn[] => {
    this.i18n.lang();
    const header = (key: string): string => this.i18n.t(`manualCorrection.table.${key}`);
    return [
      { key: 'title', header: header('challenge') },
      { key: 'pending', header: header('pending'), width: '150px' },
      { key: 'progress', header: header('progress'), width: '120px', align: 'center' },
      { key: 'teacherDueShort', header: header('teacherDue'), priority: 'secondary' },
      { key: 'closesShort', header: header('closes'), priority: 'secondary' },
      { key: 'action', header: header('action'), width: '150px', align: 'right' },
    ];
  });

  protected readonly rows = computed((): GenericTableRow[] =>
    this.groups().map(group => ({
      contentId: group.contentId,
      title: group.title,
      pending: group.pending,
      progress: `${group.graded}/${group.total}`,
      teacherDueShort: group.teacherDueShort,
      closesShort: group.closesShort,
      urgentIn: group.urgentIn,
    })),
  );
}
