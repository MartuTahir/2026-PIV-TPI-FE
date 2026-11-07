import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCard,
  GenericDropdown,
  GenericMenuItem,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  ViewMode,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  PoolBadge,
  poolBadgeOf,
} from '../../practical-challenges/data-access/challenge-pool-count.service';
import { Challenge } from '../../types/challenge-response';
import { CHALLENGE_SETTINGS_DEFAULTS } from '../../types/challenge-settings';
import {
  canManageChallenge,
  challengeStatusTone,
  formatChallengeDate,
} from '../../utils/challenge-authoring.util';
import { offersQuizEdit } from '../../utils/quiz-edit-availability.util';

/** Id of the details region the row triggers disclose; the catalog page owns the element. */
export const CATALOG_PANEL_ID = 'challenge-side-panel';

/**
 * Presentational table displaying the teacher's challenges catalog.
 * Uses the kit's three-dots `GenericDropdown` for row actions and notifies parent of selections.
 * Renders the same challenges and actions as a responsive `GenericCard` grid
 * when `viewMode` is `cards`; switching views never changes data or order.
 */
@Component({
  selector: 'app-teacher-catalog-table',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCard,
    GenericDropdown,
    GenericTable,
    GenericTableCell,
    TPipe,
  ],
  templateUrl: './teacher-catalog-table.component.html',
  styleUrl: './teacher-catalog-table.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeacherCatalogTableComponent {
  private readonly i18n = inject(I18nPort);
  private readonly regionalFormat = inject(RegionalFormatService);

  readonly challenges = input.required<readonly Challenge[]>();
  readonly selectedChallengeId = input<string | null>(null);
  /** Cards or list presentation of the same challenges; never changes data or order. */
  readonly viewMode = input<ViewMode>('list');
  /** Id of the details region disclosed by the row triggers (`aria-controls` target). */
  readonly panelId = input<string>(CATALOG_PANEL_ID);

  /** Authenticated user; the engine only accepts authoring actions from the author or an admin. */
  readonly currentUserId = input<string | null>(null);
  readonly isAdmin = input(false);
  readonly canViewHistory = input(false);
  /** Whether the viewer can open the attempt tracking of a challenge (professors with own cohorts). */
  readonly canViewTracking = input(false);
  /** Pool rows per challenge id, base included; a challenge with no entry shows no pool badge. */
  readonly variantCounts = input<ReadonlyMap<string, number>>(new Map<string, number>());

  /** Reveals the challenge in the catalog's detail drawer. */
  readonly selectChallenge = output<Challenge>();
  readonly preview = output<Challenge>();
  readonly openHistory = output<Challenge>();
  /** Opens the attempt tracking entry of the chosen challenge. */
  readonly tracking = output<Challenge>();
  /** Opens the authoring form to edit the challenge. */
  readonly edit = output<Challenge>();
  /** Opens the composer of the challenge's quiz to edit its questions. */
  readonly editQuestions = output<Challenge>();
  readonly publish = output<Challenge>();
  readonly remove = output<Challenge>();
  readonly content = output<Challenge>();
  /** Opens the student attempts view for the challenge. */
  readonly viewStudentAttempts = output<Challenge>();
  /** Shares the challenge in the professors' marketplace (G09-HU46). */
  readonly share = output<Challenge>();
  /** Withdraws the challenge from the professors' marketplace. */
  readonly unshare = output<Challenge>();
  /** Challenge whose marketplace request is in flight; its button stays disabled meanwhile. */
  readonly sharingBusyId = input<string | null>(null);
  /** Challenge being published in Motor; its action stays visible but cannot be repeated. */
  readonly publishingChallengeId = input<string | null>(null);
  /** Challenge whose archive request is in flight; its row answers everything as disabled. */
  readonly archivingChallengeId = input<string | null>(null);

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

  statusTone(item: Challenge): 'success' | 'neutral' {
    return challengeStatusTone(item.status);
  }

  rowFor(row: GenericTableRow): Challenge {
    return this.rowMap().get(String(row['id']))!;
  }

  /** Only non-archived theoretical challenges can be shared in this delivery. */
  canShare(item: Challenge): boolean {
    return item.type === 'THEORETICAL' && item.status !== 'ARCHIVED';
  }

  canManage(item: Challenge): boolean {
    return canManageChallenge(item, this.currentUserId(), this.isAdmin());
  }

  /** Edit opens the authoring form; an archived challenge keeps its definition closed. */
  canEdit(item: Challenge): boolean {
    return this.canManage(item) && item.status !== 'ARCHIVED';
  }

  /** Pool badge of a row, or null when the challenge is not a pool or its size is unknown. */
  poolBadge(item: Challenge): PoolBadge | null {
    return poolBadgeOf(this.variantCounts().get(item.id));
  }

  /** A draft has no attempts yet, so tracking is offered once the challenge is published. */
  canTrack(item: Challenge): boolean {
    return this.canViewTracking() && item.status !== 'DRAFT';
  }

  /**
   * A status PATCH for the challenge is in flight (archiving or publishing): the whole row
   * answers as disabled, so a second status operation can never race the first one.
   */
  rowInFlight(item: Challenge): boolean {
    return this.archivingChallengeId() === item.id || this.publishingChallengeId() === item.id;
  }

  rowActionsFor(item: Challenge): GenericMenuItem[] {
    // Look, prepare, publish, consult; the destructive action always goes last.
    const manage = this.canManage(item);
    const editable = this.canEdit(item);
    const actions: GenericMenuItem[] = [
      { id: 'preview', label: this.i18n.t('teacherCatalog.preview') },
      // A single attempts entry for both views: the cohort tracking drawer when the
      // viewer can open it, the student attempts page otherwise.
      {
        id: this.canTrack(item) ? 'tracking' : 'studentAttempts',
        label: this.i18n.t('teacherCatalog.viewAttempts'),
      },
    ];
    if (editable) {
      if (offersQuizEdit(item, manage)) {
        // Only an archived challenge closes its questions, and an archived one never gets here.
        actions.push({ id: 'editQuestions', label: this.i18n.t('teacherCatalog.editQuestions') });
      }
      if (item.type === 'PRACTICAL' && item.incomplete) {
        actions.push({ id: 'content', label: this.i18n.t('teacherCatalog.loadContent') });
      }
    }
    if (manage && item.status === 'DRAFT') {
      const publishing = this.publishingChallengeId() === item.id;
      actions.push({
        id: 'publish',
        label: this.i18n.t(publishing ? 'challengeForm.publishing' : 'teacherCatalog.publish'),
        disabled: publishing,
      });
    }
    if (manage && this.canShare(item)) {
      actions.push({
        id: item.sharingId ? 'unshare' : 'share',
        label: this.i18n.t(item.sharingId ? 'teacherCatalog.unshare' : 'teacherCatalog.share'),
        disabled: this.sharingBusyId() === item.id,
      });
    }
    if (this.canViewHistory()) {
      actions.push({ id: 'history', label: this.i18n.t('teacherCatalog.history') });
    }
    if (editable) {
      actions.push({ id: 'remove', label: this.i18n.t('teacherCatalog.remove'), danger: true });
    }

    // The row is mid-flight while its archive request runs: nothing else may act on it.
    return this.archivingChallengeId() === item.id
      ? actions.map(action => ({ ...action, disabled: true }))
      : actions;
  }

  onActionSelect(item: Challenge, actionId: string): void {
    switch (actionId) {
      case 'studentAttempts':
        this.viewStudentAttempts.emit(item);
        break;
      case 'preview':
        this.preview.emit(item);
        break;
      case 'history':
        this.openHistory.emit(item);
        break;
      case 'tracking':
        this.tracking.emit(item);
        break;
      case 'publish':
        this.publish.emit(item);
        break;
      case 'content':
        this.content.emit(item);
        break;
      case 'share':
        this.share.emit(item);
        break;
      case 'unshare':
        this.unshare.emit(item);
        break;
      case 'editQuestions':
        this.editQuestions.emit(item);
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
    const xp = settings?.xp;
    const coins = settings?.coins;
    return {
      xp:
        xp === null || xp === undefined
          ? null
          : this.i18n.t(
              settings?.xpSemantics === 'MAX_PROPORTIONAL'
                ? 'teacherCatalog.xpValue'
                : 'teacherCatalog.xpFlatValue',
              { value: xp },
            ),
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

  dateTimeLabel(value: string): string {
    const unavailable = this.i18n.t('teacherCatalog.unavailableDate');
    return formatChallengeDate(value, unavailable, unavailable, this.regionalFormat);
  }
}
