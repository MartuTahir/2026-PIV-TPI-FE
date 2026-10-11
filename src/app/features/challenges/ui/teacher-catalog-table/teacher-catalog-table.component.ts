import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButtonStyle,
  GenericMenuItem,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
} from '@2026-p4-fe/ui';

import { RowActionsMenuComponent } from '../../../../core/ui/row-actions-menu/row-actions-menu.component';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { Challenge } from '../../types/challenge-response';
import { CHALLENGE_SETTINGS_DEFAULTS } from '../../types/challenge-settings';
import { canManageChallenge } from '../../utils/challenge-authoring.util';

/**
 * Presentational table displaying the teacher's challenges catalog.
 * Uses Backoffice row-actions-menu for actions and notifies parent of selections.
 */
@Component({
  selector: 'app-teacher-catalog-table',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    GenericBadge,
    GenericButtonStyle,
    GenericTable,
    GenericTableCell,
    RowActionsMenuComponent,
    TPipe,
  ],
  templateUrl: './teacher-catalog-table.component.html',
  styleUrl: './teacher-catalog-table.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeacherCatalogTableComponent {
  private readonly i18n = inject(I18nPort);

  readonly challenges = input.required<readonly Challenge[]>();
  readonly selectedChallengeId = input<string | null>(null);

  /** Authenticated user; the engine only accepts authoring actions from the author or an admin. */
  readonly currentUserId = input<string | null>(null);
  readonly isAdmin = input(false);
  readonly canViewHistory = input(false);

  readonly selectChallenge = output<Challenge>();
  readonly openHistory = output<Challenge>();
  readonly edit = output<Challenge>();
  readonly publish = output<Challenge>();
  readonly remove = output<Challenge>();
  readonly content = output<Challenge>();

  readonly rows = computed<GenericTableRow[]>(() =>
    this.challenges().map(item => ({ id: item.id })),
  );

  private readonly rowMap = computed(() => new Map(this.challenges().map(item => [item.id, item])));

  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return ['title', 'type', 'difficulty', 'dueDate', 'rules', 'rewards', 'status', 'actions'].map(
      key => ({
        key,
        header: this.i18n.t('teacherCatalog.columns.' + key),
        ...(key === 'actions' ? { align: 'right' as const } : {}),
      }),
    );
  });

  rowFor(row: GenericTableRow): Challenge {
    return this.rowMap().get(String(row['id']))!;
  }

  canManage(item: Challenge): boolean {
    return canManageChallenge(item, this.currentUserId(), this.isAdmin());
  }

  rowActionsFor(item: Challenge): readonly GenericMenuItem[] {
    const actions: GenericMenuItem[] = [
      { id: 'details', label: this.i18n.t('teacherCatalog.viewDetails') },
    ];
    if (this.canViewHistory()) {
      actions.push({ id: 'history', label: this.i18n.t('teacherCatalog.history') });
    }

    if (this.canManage(item)) {
      if (item.status === 'DRAFT') {
        actions.push({ id: 'publish', label: this.i18n.t('teacherCatalog.publish') });
      }
      if (item.status !== 'ARCHIVED' && item.type === 'PRACTICAL' && item.incomplete) {
        actions.push({ id: 'content', label: this.i18n.t('teacherCatalog.loadContent') });
      }
      if (item.status !== 'ARCHIVED') {
        actions.push({ id: 'edit', label: this.i18n.t('teacherCatalog.edit') });
        actions.push({ id: 'remove', label: this.i18n.t('teacherCatalog.remove'), danger: true });
      }
    }

    return actions;
  }

  onActionSelect(item: Challenge, actionId: string): void {
    switch (actionId) {
      case 'details':
        this.selectChallenge.emit(item);
        break;
      case 'history':
        this.openHistory.emit(item);
        break;
      case 'publish':
        this.publish.emit(item);
        break;
      case 'content':
        this.content.emit(item);
        break;
      case 'edit':
        this.edit.emit(item);
        break;
      case 'remove':
        this.remove.emit(item);
        break;
    }
  }

  /**
   * Reward lines for a version; a `null` line means that reward uses the engine default.
   */
  rewardFacts(item: Challenge): { xp: string | null; coins: string | null } {
    const settings = item.settings;
    const xp = settings?.xpMultiplier;
    const coins = settings?.coins;
    return {
      xp:
        xp === null || xp === undefined
          ? null
          : this.i18n.t('teacherCatalog.xpValue', { value: xp }),
      coins:
        coins === null || coins === undefined
          ? null
          : this.i18n.t('teacherCatalog.coinsValue', { count: coins }),
    };
  }

  /** Top of the version's score scale, not necessarily a percentage. */
  scoreScale(item: Challenge): number {
    return item.settings?.maxScore ?? CHALLENGE_SETTINGS_DEFAULTS.maxScore;
  }

  formatDate(value: string | null | undefined): string {
    if (!value) return this.i18n.t('teacherCatalog.noDueDate');
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return this.i18n.t('teacherCatalog.unavailableDate');
    return new Intl.DateTimeFormat(this.i18n.lang() === 'es' ? 'es-AR' : 'en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  }
}
