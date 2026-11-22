import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { Observable } from 'rxjs';

import {
  GenericBadge,
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericConfirmModal,
  GenericIcon,
  GenericItemIcon,
  GenericSkeleton,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  GenericTableSeparator,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { valueOr } from '../../../../core/http';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { PageComponent } from '../../../../core/layout/page/page.component';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ToastService } from '../../../../core/services/toast.service';
import { bindCasinoCourseCrumb } from '../../data-access/casino-course-crumb';
import { casinoNow } from '../../data-access/casino-clock';
import { casinoErrorText } from '../../data-access/casino-errors';
import {
  bankCoverage,
  hasConfig,
  isOverBudget,
  roomFacts,
  roomRuleGroups,
  roomStats,
  rouletteBetRows,
} from '../../data-access/casino-room-detail';
import {
  enumKey,
  formatClockTime,
  isRoomOpenNow,
  plainNumber,
  roomOpenStatus,
} from '../../data-access/casino-room-display';
import { roomFormFrom } from '../../data-access/casino-room-form';
import { roomReading } from '../../data-access/casino-room-reading';
import { CasinoService, isBankNotConfigured } from '../../data-access/casino.service';
import { CasinoRoomStatus } from '../../data-access/casino.models';
import { CasinoLoadErrorComponent } from '../../ui/casino-load-error/casino-load-error.component';
import { cohortDisplayName } from '../../../courses/data-access/cohort-settings.models';
import { CoursesService } from '../../../courses/data-access/courses.service';

type Action = 'publish' | 'pause' | 'delete';

const STATUS_TONE: Record<CasinoRoomStatus, 'neutral' | 'success' | 'gold'> = {
  DRAFT: 'neutral',
  PUBLISHED: 'success',
  PAUSED: 'gold',
};

/**
 * One room laid out like the detail of a chest: the status and the staff actions in the header, a
 * summary with the figures that matter and the facts of when it is played, then the rules of its
 * game. The staff reads it from the management route (any status) and publishes, pauses or deletes
 * it after a confirmation; a student reads the published one, with no action and no bank figure.
 */
@Component({
  selector: 'app-casino-room-detail-page',
  imports: [
    CasinoLoadErrorComponent,
    GenericBadge,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCard,
    GenericConfirmModal,
    GenericIcon,
    GenericItemIcon,
    GenericSkeleton,
    GenericTable,
    GenericTableCell,
    GenericTableSeparator,
    GenericTitle,
    PageComponent,
    RouterLink,
    TPipe,
  ],
  templateUrl: './casino-room-detail-page.component.html',
  styleUrl: './casino-room-detail-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CasinoRoomDetailPageComponent {
  private readonly i18n = inject(I18nPort);
  private readonly permissions = inject(PermissionsService);
  private readonly casino = inject(CasinoService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  /** Route params. */
  readonly courseId = input.required<string>();
  readonly roomId = input.required<string>();

  /** The same capability that picks the teacher view of the rooms list. */
  protected readonly staff = computed(() => this.permissions.can('manageCourseCatalog'));

  private readonly roomResource = this.casino.room(
    () => this.courseId(),
    () => this.roomId(),
    () => this.staff(),
  );
  /** Staff only: what one round may pay is checked against its budget before publishing. */
  private readonly bankResource = this.casino.bank(() =>
    this.staff() ? this.courseId() : undefined,
  );

  /** The name of the course under the title, as the rooms list shows it. */
  private readonly cohorts = inject(CoursesService).getMyActiveCohortsResource(() => true);
  protected readonly courseName = computed(() => {
    const cohort = this.cohorts.value()?.content.find(item => item.id === this.courseId());
    return cohort ? cohortDisplayName(cohort) : '';
  });

  /** The staff action in flight: the others wait for it. */
  protected readonly busy = signal<Action | null>(null);
  protected readonly actionError = signal('');
  /** The action whose confirmation is open. */
  protected readonly confirming = signal<Action | null>(null);

  protected readonly room = computed(() => valueOr(this.roomResource, undefined));
  protected readonly error = computed(() => this.roomResource.error());
  protected readonly backLink = computed(
    () => `/game-rooms/${encodeURIComponent(this.courseId())}`,
  );
  protected readonly editLink = computed(
    () => `${this.backLink()}/rooms/${encodeURIComponent(this.roomId())}/edit`,
  );
  protected readonly playLink = computed(
    () => `${this.backLink()}/rooms/${encodeURIComponent(this.roomId())}/play`,
  );

  protected readonly status = computed(() => this.room()?.status);
  protected readonly statusTone = computed(() => STATUS_TONE[this.status() ?? 'DRAFT']);
  protected readonly statusKey = computed(() => enumKey(this.status() ?? 'DRAFT'));
  protected readonly gameKey = computed(() => enumKey(this.room()?.game ?? 'ROULETTE'));
  protected readonly banked = computed(() => this.room()?.game !== 'TRUCO');
  private readonly now = casinoNow();
  protected readonly studentStatus = computed(() => {
    this.i18n.lang();
    const room = this.room();
    return room ? roomOpenStatus(room, this.i18n, this.now()) : null;
  });
  protected readonly canPlay = computed(() => {
    const room = this.room();
    return room ? isRoomOpenNow(room, this.now()) : false;
  });
  protected readonly closedPlayLabel = computed(() => {
    this.i18n.lang();
    const time = formatClockTime(this.room()?.opensAt);
    return time
      ? this.i18n.t('casino.detail.playOpensAt', { time })
      : this.i18n.t('casino.detail.playClosed');
  });

  /** What one round costs the bank against its budget; staff only, never for the truco. */
  private readonly coverage = computed(() => {
    const room = this.room();
    if (!room || !this.staff()) return null;
    return bankCoverage(room, valueOr(this.bankResource, undefined));
  });
  private readonly bankMissing = computed(() => {
    const failure = this.bankResource.error();
    return !!failure && isBankNotConfigured(failure);
  });

  /** Before publishing a draft or a paused room: what tpi-market would refuse. */
  protected readonly publishWarning = computed((): string => {
    this.i18n.lang();
    const room = this.room();
    if (!room || !this.staff() || room.status === 'PUBLISHED' || room.game === 'TRUCO') return '';
    if (this.bankMissing()) return this.i18n.t('casino.form.bank.notConfigured');
    const coverage = this.coverage();
    if (!coverage || !isOverBudget(coverage)) return '';
    return this.i18n.t('casino.detail.bankShort', {
      per: this.i18n.t(`casino.form.reading.${room.game === 'ROULETTE' ? 'perSpin' : 'perRound'}`),
      need: plainNumber(this.i18n, coverage.need),
      budget: plainNumber(this.i18n, coverage.budget),
    });
  });

  protected readonly reading = computed(() => {
    this.i18n.lang();
    const room = this.room();
    return room && hasConfig(room)
      ? roomReading(roomFormFrom(room), this.i18n, this.staff() ? 'staff' : 'student').join(' ')
      : '';
  });
  protected readonly stats = computed(() => {
    this.i18n.lang();
    const room = this.room();
    return room ? roomStats(room, this.i18n, this.coverage()) : [];
  });
  protected readonly facts = computed(() => {
    this.i18n.lang();
    const room = this.room();
    return room ? roomFacts(room, this.i18n, this.staff()) : [];
  });
  protected readonly ruleGroups = computed(() => {
    this.i18n.lang();
    const room = this.room();
    return room ? roomRuleGroups(room, this.i18n) : [];
  });
  protected readonly betRows = computed((): GenericTableRow[] => {
    this.i18n.lang();
    const room = this.room();
    return room ? rouletteBetRows(room, this.i18n) : [];
  });
  protected readonly betColumns = computed((): GenericTableColumn[] => {
    this.i18n.lang();
    return [
      { key: 'name', header: this.i18n.t('casino.detail.columnType') },
      { key: 'payout', header: this.i18n.t('casino.detail.columnPayout'), align: 'right' },
      { key: 'cap', header: this.i18n.t('casino.detail.columnCap'), align: 'right' },
    ];
  });
  protected readonly isSeparatorRow = (row: GenericTableRow): boolean => row['group'] != null;
  protected readonly sectionTitleKey = computed(() => `casino.detail.rulesTitle.${this.gameKey()}`);

  /** Texts of the open confirmation. */
  protected readonly confirmation = computed(() => {
    this.i18n.lang();
    const action = this.confirming();
    const room = this.room();
    if (!action || !room) return null;
    const key = (part: string): string => this.i18n.t(`casino.actions.${action}${part}`);
    return {
      title:
        action === 'delete'
          ? this.i18n.t('casino.actions.deleteTitle', { name: room.name })
          : key('Title'),
      message: key('Message'),
      confirm: key('Confirm'),
      destructive: action !== 'publish',
    };
  });

  constructor() {
    bindCasinoCourseCrumb(this.courseId, () => {
      const roomName = this.room()?.name;
      return roomName ? { label: roomName } : null;
    });
  }

  protected reload(): void {
    this.roomResource.reload();
  }

  protected ask(action: Action): void {
    if (this.busy()) return;
    this.confirming.set(action);
  }

  protected closeConfirmation(): void {
    this.confirming.set(null);
  }

  /** Runs the confirmed action. */
  protected confirm(): void {
    const action = this.confirming();
    this.confirming.set(null);
    const course = this.courseId();
    const room = Number(this.roomId());
    switch (action) {
      case 'publish':
        this.run('publish', this.casino.publishRoom(course, room), 'published');
        break;
      case 'pause':
        this.run('pause', this.casino.pauseRoom(course, room), 'paused');
        break;
      case 'delete':
        this.run('delete', this.casino.deleteRoom(course, room), 'deleted');
        break;
    }
  }

  /** Runs one staff action: its result is told by a toast, its failure above the summary. */
  private run(action: Action, request: Observable<unknown>, doneKey: string): void {
    if (this.busy()) return;
    this.busy.set(action);
    this.actionError.set('');
    request.subscribe({
      next: () => {
        this.busy.set(null);
        this.toast.success(this.i18n.t(`casino.actions.${doneKey}`));
        // A deleted room has no detail any more: back to the list.
        if (action === 'delete') void this.router.navigateByUrl(this.backLink());
        else this.roomResource.reload();
      },
      error: (failure: unknown) => {
        this.busy.set(null);
        this.actionError.set(casinoErrorText(this.i18n, failure));
      },
    });
  }
}
