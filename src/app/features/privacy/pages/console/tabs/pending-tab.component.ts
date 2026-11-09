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
    <p class="lead">{{ 'privacy.pending.lead' | t: { count: store.pendingCount() } }}</p>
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
        [pageSize]="8"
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
  styles: `
    .lead {
      margin: 0 0 var(--space-4, 1rem);
      color: var(--tpi-text-secondary);
    }
  `,
})
export class PendingTabComponent {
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

  protected readonly rows = computed<GenericTableRow[]>(() => {
    this.i18n.lang();
    return (this.store.tasks.value()?.tasks ?? []).map(task => ({
      id: task.id,
      reference: task.referenceId ?? null,
      typeName: this.i18n.t(`privacy.pending.types.${task.taskType}`),
      urgent: task.urgent,
      urgentMark: '',
      due: task.dueAt ? new Date(task.dueAt).toLocaleDateString(this.i18n.locale()) : '',
    }));
  });
}
