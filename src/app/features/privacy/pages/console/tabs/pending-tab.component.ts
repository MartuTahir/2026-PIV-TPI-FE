import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import {
  GenericBadge,
  GenericTable,
  GenericTableCell,
  type GenericTableAction,
  type GenericTableColumn,
  type GenericTableRow,
} from '@2026-p4-fe/ui';

import { ErrorStateComponent } from '../../../../../core/ui/error-state/error-state.component';
import { I18nPort, TPipe } from '../../../../../core/i18n';
import { PrivacyInboxStore } from '../../../data-access/privacy-inbox.store';
import { PrivacyPager } from '../../../data-access/privacy-pager';
import { safeValue } from '../../../data-access/safe-value';

/**
 * "My pending": what this resolver has to do, with a counter. Nobody depends on the bell: the tasks
 * live here too. Opening a task opens its request in the inbox drawer.
 */
@Component({
  selector: 'app-privacy-pending-tab',
  standalone: true,
  imports: [ErrorStateComponent, GenericBadge, GenericTable, GenericTableCell, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.tasks.error()) {
      <app-error-state
        [description]="'privacy.pending.loadError' | t"
        [retryLabel]="'common.actions.retry' | t"
        (retry)="store.tasks.reload()"
      />
    } @else {
      <generic-table
        [columns]="columns()"
        [rows]="rows()"
        [actions]="actions()"
        [actionsHeader]="pager.actionsHeader()"
        [pageSize]="8"
        [pageSizeOptions]="pager.sizes"
        [paginationLabels]="pager.labels()"
        [searchPlaceholder]="pager.search()"
        [rangeLabel]="pager.range()"
        [caption]="'privacy.pending.caption' | t"
        [emptyMessage]="'privacy.pending.empty' | t"
        (actionClick)="store.select($any($event).row['reference'])"
      >
        <ng-template genericTableCell="urgentMark" let-row>
          @if (row['urgent']) {
            <generic-badge tone="danger">{{ 'privacy.pending.urgent' | t }}</generic-badge>
          }
        </ng-template>
      </generic-table>
    }
  `,
  styleUrl: './pending-tab.component.css',
})
export class PendingTabComponent {
  protected readonly pager = inject(PrivacyPager);
  protected readonly store = inject(PrivacyInboxStore);
  private readonly i18n = inject(I18nPort);

  protected readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      { key: 'typeName', header: this.i18n.t('privacy.pending.task'), priority: 'primary' },
      { key: 'urgentMark', header: this.i18n.t('privacy.pending.urgency'), priority: 'primary' },
      { key: 'due', header: this.i18n.t('privacy.pending.due') },
    ];
  });

  protected readonly actions = computed<GenericTableAction[]>(() => {
    this.i18n.lang();
    return [{ id: 'open', label: this.i18n.t('privacy.inbox.open'), icon: 'eye' }];
  });

  /** The task and the request it is about, e.g. "Revisar una solicitud · DR-2026-000105". */
  private taskName(type: string, reference: string | undefined): string {
    const name = this.i18n.t(`privacy.pending.types.${type}`);
    const number = this.store.rows().find(request => request.id === reference)?.number;
    return number ? `${name} · ${number}` : name;
  }

  protected readonly rows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    return (safeValue(this.store.tasks)?.tasks ?? []).map(task => ({
      id: task.id,
      reference: task.referenceId ?? null,
      typeName: this.taskName(task.taskType, task.referenceId),
      urgent: task.urgent,
      urgentMark: '',
      due: task.dueAt ? new Date(task.dueAt).toLocaleDateString(this.i18n.locale()) : '',
    }));
  });
}
