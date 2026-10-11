import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCard,
  GenericIcon,
  GenericModal,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  GenericText,
  GenericTitle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { Challenge } from '../../types/challenge-response';
import { CHALLENGE_SETTINGS_DEFAULTS } from '../../types/challenge-settings';

/** Both catalog layouts compose the same metadata and authoring actions from the UI kit. */
@Component({
  selector: 'app-teacher-catalog-table',
  imports: [
    NgTemplateOutlet,
    RouterLink,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCard,
    GenericIcon,
    GenericModal,
    OverlayFocusDirective,
    GenericTable,
    GenericTableCell,
    GenericText,
    GenericTitle,
    TPipe,
  ],
  templateUrl: './teacher-catalog-table.component.html',
  styleUrl: './teacher-catalog-table.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeacherCatalogTableComponent {
  private readonly i18n = inject(I18nPort);

  readonly challenges = input.required<readonly Challenge[]>();
  readonly mode = input<ViewMode>('list');
  /** Authenticated user; the engine only accepts authoring actions from the author or an admin. */
  readonly currentUserId = input<string | null>(null);
  readonly isAdmin = input(false);
  readonly edit = output<Challenge>();
  readonly publish = output<Challenge>();
  readonly history = output<Challenge>();
  readonly remove = output<Challenge>();
  readonly content = output<Challenge>();
  /** Shares the challenge in the professors' marketplace (G09-HU46). */
  readonly share = output<Challenge>();
  /** Withdraws the challenge from the professors' marketplace. */
  readonly unshare = output<Challenge>();
  /** Challenge whose marketplace request is in flight; its button stays disabled meanwhile. */
  readonly sharingBusyId = input<string | null>(null);
  readonly selectedId = signal<string | null>(null);
  readonly selectedChallenge = computed(
    () => this.challenges().find(item => item.id === this.selectedId()) ?? null,
  );

  readonly rows = computed<GenericTableRow[]>(() =>
    this.challenges().map(item => ({ id: item.id })),
  );
  private readonly rowMap = computed(() => new Map(this.challenges().map(item => [item.id, item])));
  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return ['title', 'type', 'difficulty', 'dueDate', 'rules', 'rewards', 'status', 'actions'].map(
      key => ({ key, header: this.i18n.t('teacherCatalog.columns.' + key) }),
    );
  });

  rowFor(row: GenericTableRow): Challenge {
    return this.rowMap().get(String(row['id']))!;
  }

  /** Requested overlay keeps details from resizing cards or shifting catalog scroll. */
  openDetails(item: Challenge): void {
    this.selectedId.set(item.id);
  }

  onDetailsOpenChange(open: boolean): void {
    if (!open) this.selectedId.set(null);
  }

  /** Only non-archived theoretical challenges can be shared in this delivery. */
  canShare(item: Challenge): boolean {
    return item.type === 'THEORETICAL' && item.status !== 'ARCHIVED';
  }

  canManage(item: Challenge): boolean {
    return this.isAdmin() || (!!this.currentUserId() && item.authorId === this.currentUserId());
  }

  /**
   * Reward lines for a version; a `null` line means that reward uses the engine default.
   * Keeping the null checks here avoids repeating the narrowing in both layouts.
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
    // Motor returns local academic deadlines without a time zone. Do not force UTC.
    return new Intl.DateTimeFormat(this.i18n.lang() === 'es' ? 'es-AR' : 'en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  }
}
