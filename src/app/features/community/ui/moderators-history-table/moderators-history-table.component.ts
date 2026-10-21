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
  GenericEmptyState,
  GenericMenuItem,
  GenericPagination,
  GenericSkeleton,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  Tone,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { AppDateTimePipe } from '../../../../core/format';
import { ResolvedPersonNameComponent } from '../../../chat/ui/resolved-person-name/resolved-person-name.component';
import type { ModeratorRow, ModeratorStatus } from '../../data-access/cohort-moderators.store';

const PAGE_SIZE = 10;

const STATUS_TONE: Record<ModeratorStatus, Tone> = {
  active: 'success',
  revoked: 'danger',
  expired: 'neutral',
};

/**
 * Moderator assignment history of a cohort: active and past, in the order received.
 * Presentational: it only asks to revoke a row; the page decides what happens next.
 * Collection view is a table (dense admin data) with client-side pages of 10.
 */
@Component({
  selector: 'app-community-moderators-history-table',
  imports: [
    AppDateTimePipe,
    GenericBadge,
    GenericDropdown,
    GenericEmptyState,
    GenericPagination,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    ResolvedPersonNameComponent,
    TPipe,
  ],
  templateUrl: './moderators-history-table.component.html',
  styleUrl: './moderators-history-table.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModeratorsHistoryTableComponent {
  private readonly i18n = inject(I18nPort);

  readonly rows = input<readonly ModeratorRow[]>([]);
  readonly loading = input(false);
  readonly canRevoke = input(false);

  readonly revokeRequested = output<ModeratorRow>();

  protected readonly pageSize = PAGE_SIZE;
  protected readonly page = signal(0);

  protected readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const keys = ['student', 'assignedBy', 'assignedAt', 'expiresAt', 'status', 'reason'];
    if (this.canRevoke()) keys.push('actions');
    return keys.map(key => ({
      key,
      header: this.i18n.t(`community.moderators.table.${key}`),
    }));
  });

  private readonly pageItems = computed(() => {
    const start = Math.min(this.page(), Math.max(0, Math.ceil(this.rows().length / PAGE_SIZE) - 1));
    return this.rows().slice(start * PAGE_SIZE, (start + 1) * PAGE_SIZE);
  });

  protected readonly tableRows = computed<GenericTableRow[]>(() =>
    this.pageItems().map(item => ({ id: item.id })),
  );

  protected readonly menu = computed<GenericMenuItem[]>(() => {
    this.i18n.lang();
    return [{ id: 'revoke', label: this.i18n.t('community.moderators.table.revoke') }];
  });

  protected itemOf(tableRow: GenericTableRow): ModeratorRow | undefined {
    return this.pageItems().find(item => item.id === tableRow['id']);
  }

  protected tone(status: ModeratorStatus): Tone {
    return STATUS_TONE[status];
  }

  protected actionsLabel(item: ModeratorRow): string {
    const name = item.studentName ?? this.i18n.t('community.moderators.table.unknownStudent');
    return this.i18n.t('community.moderators.table.actionsFor', { name });
  }
}
