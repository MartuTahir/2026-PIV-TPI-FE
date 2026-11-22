import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { Observable } from 'rxjs';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericDataList,
  GenericEmptyState,
  GenericPageHeader,
  GenericPagination,
  GenericSkeleton,
  GenericText,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';
import { formatPlatformNumber } from '../../../../core/format';
import { valueOr } from '../../../../core/http';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { BreadcrumbService } from '../../../../core/layout/breadcrumb/breadcrumb.service';
import { PAGE_SIZE, PAGE_SIZE_OPTIONS, SpringPagedModel } from '../../../../core/pagination';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ToastService } from '../../../../core/services/toast.service';
import { cohortDisplayName } from '../../../courses/data-access/cohort-settings.models';
import { CoursesService } from '../../../courses/data-access/courses.service';
import { casinoErrorText } from '../../data-access/casino-errors';
import { RoomFact, coinAmount } from '../../data-access/casino-room-display';
import {
  CasinoBank,
  CasinoBankConfig,
  CasinoRefillPeriod,
  CasinoRoom,
} from '../../data-access/casino.models';
import {
  CasinoService,
  casinoErrorKind,
  isBankNotConfigured,
} from '../../data-access/casino.service';
import {
  CasinoBankDrawerComponent,
  CasinoBankDrawerMode,
} from '../../ui/casino-bank-drawer/casino-bank-drawer.component';
import {
  CasinoLoadErrorComponent,
  CasinoLoadErrorKind,
} from '../../ui/casino-load-error/casino-load-error.component';
import { CasinoRoomCardComponent } from '../../ui/casino-room-card/casino-room-card.component';

type RoomsPage = SpringPagedModel<CasinoRoom>;

const REFILL_TEXT: Record<CasinoRefillPeriod, string> = {
  WEEK: 'bank.refillWeek',
  COHORT: 'bank.refillCohort',
};

/**
 * The game rooms of one course. The staff (whoever manages the course market) reads every room in
 * any status, plus the bank and the totals of the casino, sets the bank up, tops it up and starts a
 * new room; a student reads the published rooms and sees no action.
 */
@Component({
  selector: 'app-casino-rooms-page',
  imports: [
    AnnouncePaginationDirective,
    CasinoBankDrawerComponent,
    CasinoLoadErrorComponent,
    CasinoRoomCardComponent,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCard,
    GenericDataList,
    GenericEmptyState,
    GenericPageHeader,
    GenericPagination,
    GenericSkeleton,
    GenericText,
    GenericTitle,
    RouterLink,
    TPipe,
  ],
  templateUrl: './casino-rooms-page.component.html',
  styleUrl: '../casino-pages.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CasinoRoomsPageComponent {
  private readonly i18n = inject(I18nPort);
  private readonly casino = inject(CasinoService);
  private readonly permissions = inject(PermissionsService);
  private readonly toast = inject(ToastService);

  /** Route param. */
  readonly courseId = input.required<string>();

  /** The same capability that opens the market management of a course. */
  protected readonly staff = computed(() => this.permissions.can('manageCourseCatalog'));

  protected readonly pageSizeOptions = PAGE_SIZE_OPTIONS.cards;
  protected readonly pageSize = signal<number>(PAGE_SIZE.cards);
  protected readonly pageIndex = signal(0);

  private readonly roomsResource = this.casino.rooms(
    () => this.courseId(),
    () => this.staff(),
    () => this.pageIndex(),
    () => this.pageSize(),
  );
  private readonly bankResource = this.casino.bank(() => this.staffCourse());
  private readonly summaryResource = this.casino.summary(() => this.staffCourse());
  // Only names the course in the header: the page works the same if it fails.
  private readonly cohorts = inject(CoursesService).getMyActiveCohortsResource(() => true);

  /** The last page that arrived, so changing the page keeps the cards instead of placeholders. */
  protected readonly roomsPage = linkedSignal<RoomsPage | undefined, RoomsPage | undefined>({
    source: () => valueOr(this.roomsResource, undefined),
    computation: (next, previous) => next ?? previous?.value,
  });
  protected readonly loading = computed(() => this.roomsResource.isLoading());
  protected readonly roomsError = computed(() => this.roomsResource.error());
  /**
   * What to say when the rooms error is final for the whole course: no access, or a 404, which on
   * the list means the course has no casino (the backend may not have it yet), never a lost room.
   */
  protected readonly denied = computed((): CasinoLoadErrorKind | undefined => {
    const error = this.roomsError();
    const kind = error ? casinoErrorKind(error) : 'generic';
    if (kind === 'generic') return undefined;
    return kind === 'notFound' ? 'unavailable' : kind;
  });

  protected readonly newRoomLink = computed(
    () => `/game-rooms/${encodeURIComponent(this.courseId())}/rooms/new`,
  );

  protected readonly bankOpen = signal(false);
  protected readonly bankMode = signal<CasinoBankDrawerMode>('config');
  protected readonly bankSaving = signal(false);
  protected readonly bankSaveError = signal('');

  protected readonly courseName = computed(() => {
    const cohort = this.cohorts.value()?.content.find(item => item.id === this.courseId());
    return cohort ? cohortDisplayName(cohort) : undefined;
  });

  constructor() {
    inject(BreadcrumbService).bindPageCrumbs(() => {
      const name = this.courseName();
      return name ? [{ label: name }] : [];
    });
  }

  protected readonly bank = computed(() => valueOr(this.bankResource, undefined));
  protected readonly bankMissing = computed(() => isBankNotConfigured(this.bankResource.error()));
  protected readonly bankError = computed(() => this.bankResource.error());
  protected readonly bankFacts = computed((): RoomFact[] => {
    this.i18n.lang();
    const bank = this.bank();
    if (!bank) return [];
    const cap = (value: number | null | undefined): string =>
      value === null || value === undefined ? this.text('value.noLimit') : this.coins(value);
    return [
      this.fact('bank.budget', this.coins(bank.bankBudget)),
      this.fact('bank.balance', this.coins(bank.bankBalance)),
      this.fact('bank.reserved', this.coins(bank.bankReserved)),
      this.fact('bank.available', this.coins(bank.bankAvailable)),
      this.fact('bank.refill', this.text(REFILL_TEXT[bank.refillPeriod])),
      this.fact('bank.maxNetWinDay', cap(bank.maxNetWinDay)),
      this.fact('bank.maxNetWinWeek', cap(bank.maxNetWinWeek)),
    ];
  });

  protected readonly summary = computed(() => valueOr(this.summaryResource, undefined));
  protected readonly summaryError = computed(() => this.summaryResource.error());
  protected readonly summaryFacts = computed((): RoomFact[] => {
    this.i18n.lang();
    const summary = this.summary();
    if (!summary) return [];
    const count = (value: number): string =>
      formatPlatformNumber(value, undefined, this.i18n.locale());
    return [
      this.fact('summary.buyIns', this.coins(summary.totalBuyIns)),
      this.fact('summary.payouts', this.coins(summary.totalPayouts)),
      this.fact('summary.netIssuance', this.coins(summary.netIssuance)),
      this.fact('summary.sessions', count(summary.sessionCount)),
      this.fact('summary.rounds', count(summary.roundCount)),
    ];
  });

  protected roomLink(room: CasinoRoom): string {
    return `/game-rooms/${encodeURIComponent(this.courseId())}/rooms/${room.roomId}`;
  }

  protected playRoomLink(room: CasinoRoom): string {
    return `${this.roomLink(room)}/play`;
  }

  protected editRoomLink(room: CasinoRoom): string {
    return `${this.roomLink(room)}/edit`;
  }

  protected setPageSize(size: number): void {
    this.pageSize.set(size);
    this.pageIndex.set(0);
  }

  protected reloadRooms(): void {
    this.roomsResource.reload();
  }

  protected reloadBank(): void {
    this.bankResource.reload();
  }

  protected reloadSummary(): void {
    this.summaryResource.reload();
  }

  protected openBank(mode: CasinoBankDrawerMode): void {
    this.bankMode.set(mode);
    this.bankSaveError.set('');
    this.bankOpen.set(true);
  }

  protected configureBank(config: CasinoBankConfig): void {
    this.saveBank(this.casino.configureBank(this.courseId(), config), 'casino.bank.saved');
  }

  protected topUpBank(amount: number): void {
    this.saveBank(this.casino.topUpBank(this.courseId(), amount), 'casino.bank.toppedUp');
  }

  private saveBank(request: Observable<CasinoBank>, doneKey: string): void {
    if (this.bankSaving()) return;
    this.bankSaving.set(true);
    this.bankSaveError.set('');
    request.subscribe({
      next: () => {
        this.bankSaving.set(false);
        this.bankOpen.set(false);
        this.toast.success(this.i18n.t(doneKey));
        this.bankResource.reload();
      },
      error: (failure: unknown) => {
        this.bankSaving.set(false);
        this.bankSaveError.set(casinoErrorText(this.i18n, failure));
      },
    });
  }

  /** The course for the staff-only reads; a student never asks for the bank or the totals. */
  private staffCourse(): string | undefined {
    return this.staff() ? this.courseId() : undefined;
  }

  private text(key: string): string {
    return this.i18n.t(`casino.${key}`);
  }

  private coins(value: number): string {
    return coinAmount(this.i18n, value);
  }

  private fact(label: string, value: string): RoomFact {
    return { label: this.text(label), value };
  }
}
