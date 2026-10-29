import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButtonStyle,
  GenericEmptyState,
  GenericPagination,
  GenericSelect,
  GenericSkeleton,
  GenericTable,
  GenericTableCell,
  type GenericSelectOption,
  type GenericTableColumn,
  type GenericTableRow,
  type Tone,
} from '@2026-p4-fe/ui';

import { AppDateTimePipe } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';
import { ResolvedPersonNameComponent } from '../../../chat/ui/resolved-person-name/resolved-person-name.component';
import type {
  ModerationAuditAction,
  ModerationAuditItem,
} from '../../data-access/community.models';

/**
 * Presentational table displaying immutable moderation audit records (HU-C6.6).
 * Follows Container/Presentational pattern: only emits filter and pagination events upward.
 */
@Component({
  selector: 'app-community-moderation-audit-table',
  imports: [
    AnnouncePaginationDirective,
    AppDateTimePipe,
    GenericBadge,
    GenericButtonStyle,
    GenericEmptyState,
    GenericPagination,
    GenericSelect,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    ResolvedPersonNameComponent,
    RouterLink,
    TPipe,
  ],
  templateUrl: './moderation-audit-table.component.html',
  styleUrl: './moderation-audit-table.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModerationAuditTableComponent {
  private readonly i18n = inject(I18nPort);

  readonly items = input<readonly ModerationAuditItem[]>([]);
  readonly loading = input(false);
  readonly total = input(0);
  readonly page = input(0);
  readonly pageSize = input(10);
  readonly actionFilter = input<string | null>(null);
  readonly moderatorFilter = input<string | null>(null);
  readonly knownModerators = input<readonly { readonly id: string; readonly name: string }[]>([]);
  readonly cohortId = input<string | null>(null);

  readonly pageChange = output<number>();
  readonly actionFilterChange = output<string | null>();
  readonly moderatorFilterChange = output<string | null>();
  readonly resetFilters = output<void>();

  protected readonly hasActiveFilters = computed(
    () => !!this.actionFilter() || !!this.moderatorFilter(),
  );

  protected readonly showPagination = computed(() => this.total() > this.pageSize());

  protected readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      {
        key: 'createdAt',
        header: this.i18n.t('community.moderation.audit.table.date'),
        sortable: true,
      },
      {
        key: 'moderator',
        header: this.i18n.t('community.moderation.audit.table.moderator'),
        sortable: true,
      },
      {
        key: 'role',
        header: this.i18n.t('community.moderation.audit.table.role'),
        sortable: true,
      },
      {
        key: 'delegated',
        header: this.i18n.t('community.moderation.audit.table.delegated'),
        sortable: true,
      },
      {
        key: 'action',
        header: this.i18n.t('community.moderation.audit.table.action'),
        sortable: true,
      },
      {
        key: 'target',
        header: this.i18n.t('community.moderation.audit.table.target'),
      },
      {
        key: 'reason',
        header: this.i18n.t('community.moderation.audit.table.reason'),
      },
    ];
  });

  protected readonly tableRows = computed<GenericTableRow[]>(() =>
    this.items().map(item => ({ id: item.id })),
  );

  protected readonly actionOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    const actions: ModerationAuditAction[] = [
      'HIDE_CONTENT',
      'RESTORE_CONTENT',
      'CLOSE_QUESTION',
      'REOPEN',
      'LOCK',
      'UNLOCK',
      'DUPLICATE',
      'FEATURE',
      'DISMISS_REPORT',
    ];
    return [
      { value: '', label: this.i18n.t('community.moderation.audit.filterActionAll') },
      ...actions.map(action => ({
        value: action,
        label: this.i18n.t(`community.moderation.audit.actions.${action}`),
      })),
    ];
  });

  protected readonly moderatorOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    const options: GenericSelectOption[] = [
      { value: '', label: this.i18n.t('community.moderation.audit.filterModeratorAll') },
    ];
    for (const mod of this.knownModerators()) {
      options.push({ value: mod.id, label: mod.name });
    }
    return options;
  });

  itemOf(tableRow: GenericTableRow): ModerationAuditItem | undefined {
    return this.items().find(item => item.id === tableRow['id']);
  }

  onActionChange(value: string): void {
    this.actionFilterChange.emit(value === '' ? null : value);
  }

  onModeratorChange(value: string): void {
    this.moderatorFilterChange.emit(value === '' ? null : value);
  }

  actionTone(action: string): Tone {
    switch (action) {
      case 'HIDE_CONTENT':
      case 'LOCK':
      case 'CLOSE_QUESTION':
        return 'danger';
      case 'RESTORE_CONTENT':
      case 'UNLOCK':
      case 'REOPEN':
        return 'success';
      case 'FEATURE':
        return 'gold';
      case 'DUPLICATE':
        return 'secondary';
      default:
        return 'neutral';
    }
  }

  targetLink(item: ModerationAuditItem): readonly (string | number)[] | null {
    const cohort = this.cohortId();
    if (!cohort) return null;
    const postId = item.targetPostId ?? (item.targetType === 'POST' ? item.targetId : null);
    if (!postId) return null;
    return ['/courses', cohort, 'community', 'posts', postId];
  }

  targetLabel(item: ModerationAuditItem): string {
    if (item.targetExcerpt && item.targetExcerpt.trim() !== '') {
      const trimmed = item.targetExcerpt.trim();
      return trimmed.length > 30 ? `${trimmed.slice(0, 30)}…` : trimmed;
    }
    const typeKey =
      item.targetType === 'POST'
        ? 'viewPost'
        : item.targetType === 'ANSWER'
          ? 'viewAnswer'
          : item.targetType === 'COMMENT'
            ? 'viewComment'
            : 'unknown';
    return this.i18n.t(`community.moderation.audit.target.${typeKey}`);
  }
}
