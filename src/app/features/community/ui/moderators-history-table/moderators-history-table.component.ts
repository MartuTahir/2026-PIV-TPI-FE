import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import type { Subscription } from 'rxjs';

import {
  GenericBadge,
  GenericButtonStyle,
  GenericEmptyState,
  GenericPagination,
  GenericSkeleton,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  Tone,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { AppDateTimePipe } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { MiniProfileService } from '../../../../core/services/mini-profile.service';
import { ChatPeopleNamesService } from '../../../chat/data-access/chat-people-names.service';
import { joinedPersonName } from '../../../chat/data-access/person-name';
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
    GenericButtonStyle,
    GenericEmptyState,
    GenericPagination,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    TPipe,
  ],
  templateUrl: './moderators-history-table.component.html',
  styleUrl: './moderators-history-table.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModeratorsHistoryTableComponent {
  private readonly i18n = inject(I18nPort);
  private readonly profiles = inject(MiniProfileService, { optional: true });
  private readonly directory = inject(ChatPeopleNamesService, { optional: true });
  private readonly auth = inject(AuthService, { optional: true });

  readonly rows = input<readonly ModeratorRow[]>([]);
  readonly loading = input(false);
  readonly canRevoke = input(false);

  readonly revokeRequested = output<ModeratorRow>();

  protected readonly pageSize = PAGE_SIZE;
  protected readonly page = signal(0);
  private readonly profileNames = signal<ReadonlyMap<string, string>>(new Map());

  protected readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const keys = ['student', 'assignedBy', 'assignedAt', 'expiresAt', 'status', 'reason'];
    if (this.canRevoke()) keys.push('actions');
    return keys.map(key => ({
      key,
      header: this.i18n.t(`community.moderators.table.${key}`),
    }));
  });

  private readonly sortedRows = computed(() => {
    const list = [...this.rows()];
    return list.sort((a, b) => {
      if (a.status === 'active' && b.status !== 'active') return -1;
      if (a.status !== 'active' && b.status === 'active') return 1;
      return 0;
    });
  });

  private readonly pageItems = computed(() => {
    const start = Math.min(
      this.page(),
      Math.max(0, Math.ceil(this.sortedRows().length / PAGE_SIZE) - 1),
    );
    return this.sortedRows().slice(start * PAGE_SIZE, (start + 1) * PAGE_SIZE);
  });

  protected readonly tableRows = computed<GenericTableRow[]>(() =>
    this.pageItems().map(item => ({ id: item.id })),
  );

  constructor() {
    effect(onCleanup => {
      const ids = new Set<string>();
      for (const row of this.rows()) {
        if (row.assignedByUserId) ids.add(row.assignedByUserId);
        if (row.revokedByUserId) ids.add(row.revokedByUserId);
      }
      if (ids.size === 0) return;
      this.directory?.request([...ids]);
      const subs: Subscription[] = [];
      if (this.profiles) {
        for (const id of ids) {
          subs.push(
            this.profiles.get(id).subscribe({
              next: card => {
                const name = joinedPersonName(card.firstNames, card.lastNames);
                if (name) {
                  this.profileNames.update(prev => {
                    const next = new Map(prev);
                    next.set(id, name);
                    return next;
                  });
                }
              },
              error: () => undefined,
            }),
          );
        }
      }
      onCleanup(() => {
        for (const sub of subs) sub.unsubscribe();
      });
    });
  }

  protected itemOf(tableRow: GenericTableRow): ModeratorRow | undefined {
    return this.pageItems().find(item => item.id === tableRow['id']);
  }

  protected personName(userId: string | null | undefined): string | null {
    if (!userId) return null;
    const fromProfile = this.profileNames().get(userId);
    if (fromProfile) return fromProfile;
    const fromDirectory = this.directory?.nameOf(userId);
    if (fromDirectory) return fromDirectory;
    const current = this.auth?.currentUser();
    if (current?.id === userId) {
      return joinedPersonName(current.firstName, current.lastName);
    }
    return null;
  }

  protected hasReasonContent(item: ModeratorRow): boolean {
    if (item.reason?.trim()) return true;
    if (item.status === 'revoked') {
      return Boolean(item.revocationReason?.trim()) || Boolean(item.revokedByUserId);
    }
    return false;
  }

  protected tone(status: ModeratorStatus): Tone {
    return STATUS_TONE[status];
  }

  protected actionsLabel(item: ModeratorRow): string {
    const name = item.studentName ?? this.i18n.t('community.moderators.table.unknownStudent');
    return this.i18n.t('community.moderators.table.actionsFor', { name });
  }
}
