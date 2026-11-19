import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericIcon,
  GenericInput,
  GenericSkeleton,
  GenericStat,
} from '@2026-p4-fe/ui';

import { AppTimePipe, RegionalFormatService } from '../../../../core/format';
import { userErrorMessage } from '../../../../core/http/user-error-message';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import {
  formatCreditDecimal,
  hasCreditValue,
} from '../../../../shared/ai-credits/data-access/ai-credit-format';
import type {
  CreditAmount,
  StudentCreditMovement,
  StudentCreditSummary,
} from '../../../../shared/ai-credits/data-access/ai-credit.models';
import { CreditAvailabilityComponent } from '../../../../shared/ai-credits/ui/credit-availability/credit-availability.component';
import {
  creditEconomyAbsent,
  creditEconomyMode,
  studentCreditView,
} from '../../../../shared/ai-credits/data-access/credit-economy-presentation';
import type { CreditEconomyMode } from '../../../../shared/ai-credits/data-access/credit-economy-v2.models';
import { CreditEconomyV2Service } from '../../../../shared/ai-credits/data-access/credit-economy-v2.service';
import {
  StudentCreditEconomyComponent,
  canRefreshCreditEconomy,
} from '../../../../shared/ai-credits/ui/student-credit-economy/student-credit-economy.component';
import { CourseTabHeaderComponent } from '../../../../shared/ui/course-tab-header/course-tab-header.component';
import { ListFilterBarComponent } from '../../../../shared/ui/list-filter-bar/list-filter-bar.component';
import { pollEvery } from '../../../../core/utils/poll-every';
import {
  COURSE_CREDITS_POLL_MS,
  canRetryCourseCredits,
  createCourseCreditContext,
} from '../../data-access/course-ai-credit-context';
import { CourseAiCreditsService } from '../../data-access/course-ai-credits.service';
import {
  MyAiCreditHistoryStore,
  myCreditDomainKey,
  myCreditKindIcon,
  myCreditKindKey,
  myCreditKindNote,
} from '../../data-access/my-ai-credit-history.store';
import { COURSES_HELP_TOPICS } from '../../help-topics';

/** Days with movements shown before the student asks for older ones with the date filter. */
const RECENT_DAYS = 3;

/**
 * Pause after the last change of a date before the range applies: each digit typed already makes
 * a date, and neither a query nor an error message is wanted for every one of them.
 */
export const RANGE_APPLY_DELAY_MS = 400;

/**
 * "Mis créditos de IA": what the student can still use of their AI assistance budget in the
 * course, what they received and what they used, and below, their movements. Reservations are
 * not listed, only told while some credits are held. Only credits: the student's answers have no
 * USD, and tokens stay out of this screen.
 */
@Component({
  selector: 'app-my-ai-credits-page',
  imports: [
    TPipe,
    AppTimePipe,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericIcon,
    GenericInput,
    GenericSkeleton,
    GenericStat,
    ErrorStateComponent,
    ListFilterBarComponent,
    HelpHintComponent,
    CreditAvailabilityComponent,
    CourseTabHeaderComponent,
    StudentCreditEconomyComponent,
  ],
  providers: [MyAiCreditHistoryStore],
  templateUrl: './my-ai-credits-page.component.html',
  styleUrl: './my-ai-credits-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MyAiCreditsPageComponent {
  readonly i18n = inject(I18nPort);
  protected readonly help = COURSES_HELP_TOPICS;
  /** Course and the optional date range of the history, shared with the professor screens. */
  readonly context = createCourseCreditContext();
  readonly summary = inject(CourseAiCreditsService).myCreditsResource(
    () => this.context.cohortId() ?? undefined,
  );
  /**
   * Credit economy V2 of the signed-in student: breakdown by origin and own market purchases. It
   * only shows in MANAGED, below the V1 balance, and is read on entry, on each refresh and when the
   * course changes. Nothing is added to the balance on the client.
   */
  readonly position = inject(CreditEconomyV2Service).myPositionResource(() => {
    const cohortId = this.context.cohortId();
    return cohortId ? { cohortId } : undefined;
  });
  /**
   * In MANAGED the balance leads with what can be spent now (`usable`) and shows the accounting
   * balance (`available`) apart: frozen or restricted rights count in the second, never in the
   * first. An unreadable spendable says "unknown", never zero. Undefined keeps the V1 balance.
   */
  readonly managedBalance = computed(() => {
    const view = studentCreditView(this.position.hasValue() ? this.position.value() : undefined);
    // Read on every pass, so the mode is remembered while each read succeeds.
    const confirmed = this.confirmedMode();
    const unknown = this.i18n.t('aiCredits.unknown');
    if (view.view !== 'MANAGED') {
      // A course read as MANAGED that fails to answer now keeps saying so: falling back to the V1
      // balance would present frozen credits as spendable.
      return this.position.error() &&
        confirmed?.mode === 'MANAGED' &&
        confirmed.cohortId === this.context.cohortId()
        ? { spendable: unknown, accounting: unknown }
        : undefined;
    }
    const locale = this.i18n.locale();
    return {
      spendable: view.spendable === null ? unknown : formatCreditDecimal(view.spendable, locale),
      accounting: formatCreditDecimal(view.accounting, locale),
    };
  });
  /**
   * How far the V1 "available" figure can be trusted while the course mode is not known yet. Until
   * the V2 position answers, the course may be MANAGED, where that figure is the accounting balance
   * and may hold frozen rights: it is not shown as spendable before the answer (`checking`), and a
   * failed or denied answer shows it with a caveat (`unverified`), since the mode stays unknown.
   * Only V2 off or a course without a V2 economy keeps the V1 figure as it is.
   */
  readonly availableState = computed<'ok' | 'checking' | 'unverified'>(() => {
    if (this.position.hasValue() || this.confirmedMode()) return 'ok';
    const error = this.position.error();
    if (error) return creditEconomyAbsent(error) ? 'ok' : 'unverified';
    return this.position.isLoading() ? 'checking' : 'ok';
  });
  /** Last mode the V2 position confirmed for the course on screen; a failed read keeps it. */
  private readonly confirmedMode = linkedSignal<
    { cohortId: string | null; mode: CreditEconomyMode | null },
    { cohortId: string; mode: CreditEconomyMode } | null
  >({
    source: () => ({
      cohortId: this.context.cohortId(),
      mode: this.position.hasValue() ? creditEconomyMode(this.position.value()?.mode) : null,
    }),
    computation: (read, previous) => {
      if (read.cohortId && read.mode) return { cohortId: read.cohortId, mode: read.mode };
      return previous?.value?.cohortId === read.cohortId ? previous.value : null;
    },
  });
  /** Purchases are Market's: the link leads to the course market, never to a refund action. */
  readonly marketLink = computed(() => {
    const cohortId = this.context.cohortId();
    return cohortId ? ['/courses', cohortId, 'market'] : null;
  });
  private readonly retained = signal<StudentCreditSummary | undefined>(undefined);
  /**
   * Last balance of this course: it stays while a refresh fails, as on the professor screens, so a
   * temporary failure never reads as an empty account. A denial hides it.
   */
  readonly data = computed(() => {
    if (this.summary.hasValue()) return this.summary.value();
    const retained = this.retained();
    return retained?.courseCohortId === this.context.cohortId() &&
      canRetryCourseCredits(this.summary.error())
      ? retained
      : undefined;
  });
  readonly errorMessage = (error: unknown): string => userErrorMessage(error, this.i18n);
  readonly canRetry = canRetryCourseCredits;
  /**
   * Uses whose real cost is not settled yet: the balance may still change, so it is never read as
   * final (a use that answered "unavailable" may have cost something too).
   */
  readonly settling = computed(() => (this.data()?.financialQuality.pendingAttempts ?? 0) > 0);

  /**
   * A course that does not limit by credits and an account never opened has nothing to count: its
   * zeros would only suggest the student cannot use AI, so the notice stands alone. Credits the
   * teachers already gave count even then: the account opens on first use, not on allocation.
   */
  readonly showBalance = computed(() => {
    const mine = this.data();
    if (!mine) return false;
    const { availability, balance } = mine;
    return (
      !(availability.status === 'NOT_ENFORCED' && availability.initializationStatus !== 'READY') ||
      hasCreditValue(balance.allocated.exactCredits) ||
      hasCreditValue(balance.consumed.exactCredits)
    );
  });
  /** "Checked on each request" is a technical detail; every other status is worth a notice. */
  readonly showAvailability = computed(
    () => !!this.data() && this.data()?.availability.status !== 'CHECK_ON_REQUEST',
  );
  /**
   * What a blocked student can do. The shared notice names the cause; this says who can unblock it
   * and that the attempt itself is not stopped.
   */
  readonly blockedHelp = computed(() => {
    const status = this.data()?.availability.status;
    return status === 'INSUFFICIENT_BUDGET' || status === 'PENDING_COURSE_POOL'
      ? `myAiCredits.blocked.${status}`
      : null;
  });
  readonly debt = computed(() => {
    const debt = this.data()?.balance.debt;
    return debt && hasCreditValue(debt.exactCredits) ? this.credits(debt) : null;
  });

  /** Credits held while AI requests are answered, as the service reports them; none, no notice. */
  readonly reserved = computed(() => {
    const reserved = this.data()?.balance.reserved;
    return reserved && hasCreditValue(reserved.exactCredits) ? this.credits(reserved) : null;
  });

  readonly history = inject(MyAiCreditHistoryStore);
  /** False while the page on display still belongs to another course or range. */
  readonly historyCurrent = computed(() => {
    const query = this.history.query();
    const range = this.context.range();
    return (
      query?.cohortId === this.context.cohortId() &&
      query?.from === range.from &&
      query?.to === range.to
    );
  });
  readonly kindKey = myCreditKindKey;
  readonly kindIcon = myCreditKindIcon;
  readonly kindNote = myCreditKindNote;
  readonly domainKey = myCreditDomainKey;
  private readonly format = inject(RegionalFormatService);
  /**
   * The movements grouped by the day they happened, in the order the service sends them, so the
   * date is said once per day. Nothing is added up: each movement keeps its own amount.
   *
   * Days and times are the student's local ones, so "Today" is their today. The Since/Until range
   * goes to the service as UTC days, as the contract defines it: near midnight a movement of the
   * range can show under the local day before or after. The professor screens show UTC instead.
   */
  readonly historyDays = computed(() => {
    this.i18n.lang();
    const today = this.format.date(new Date());
    const yesterday = this.format.date(new Date(Date.now() - 86_400_000));
    const days = new Map<string, StudentCreditMovement[]>();
    for (const item of this.history.items()) {
      const key = this.format.date(item.occurredAt);
      days.set(key, [...(days.get(key) ?? []), item]);
    }
    return [...days].map(([key, items]) => ({
      key,
      items,
      label:
        key === today
          ? this.i18n.t('myAiCredits.history.today')
          : key === yesterday
            ? this.i18n.t('myAiCredits.history.yesterday')
            : key,
    }));
  });
  /** When the balance was read, in the regional format the rest of the page uses. */
  readonly updated = computed(() => {
    this.i18n.lang();
    const asOf = this.data()?.asOf;
    return asOf ? this.format.dateTime(asOf) : '';
  });
  /** A range the student applied; without one, only the most recent days are shown. */
  readonly filtered = computed(() => !!this.context.range().from);
  readonly visibleDays = computed(() =>
    this.filtered() ? this.historyDays() : this.historyDays().slice(0, RECENT_DAYS),
  );
  /**
   * The next page is asked for while it may still complete the days on display: always within a
   * range, and in the recent view until a day older than the recent ones arrives.
   */
  readonly canLoadMore = computed(
    () =>
      this.history.nextCursor() !== null &&
      !this.history.page.error() &&
      (this.filtered() || this.historyDays().length <= RECENT_DAYS),
  );
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  /** "Ver más", focused through the kit instead of its inner markup. */
  private readonly moreButton = viewChild('moreButton', { read: GenericButton });
  /** Movements on display when "Ver más" was asked for; the first one after them gets the focus. */
  private readonly shownBeforeMore = signal<number | null>(null);
  /** The pending application of a typed range, replaced by each new change. */
  private rangeTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.rangeTimer));
    // Read again silently while the page is on screen, and at once when its tab comes back; a
    // denial stops asking. The last balance stays on screen while each read runs.
    pollEvery(
      () => {
        if (canRetryCourseCredits(this.summary.error())) this.summary.reload();
        if (!this.position.isLoading() && canRefreshCreditEconomy(this.position.error()))
          this.position.reload();
      },
      { intervalMs: COURSE_CREDITS_POLL_MS, isBusy: () => this.summary.isLoading() },
    );
    effect(() => {
      const cohortId = this.context.cohortId();
      const mine = this.summary.hasValue() ? this.summary.value() : undefined;
      if (!cohortId) {
        this.retained.set(undefined);
        return;
      }
      if (mine?.courseCohortId !== cohortId) return;
      const previous = untracked(this.retained);
      this.retained.set(mine);
      // A balance that moved since the last read has movements the list does not show yet, as after
      // a use of the assistance: the history is read again only then, not on every refresh.
      if (previous?.courseCohortId === cohortId && accountChanged(previous, mine))
        untracked(() => this.history.refresh());
    });
    effect(() => {
      const cohortId = this.context.cohortId();
      this.history.setQuery(
        cohortId ? { cohortId, view: 'MOVEMENTS', ...this.context.range() } : undefined,
      );
    });
    effect(() => {
      const before = this.shownBeforeMore();
      const items = this.history.items();
      if (before === null || items.length === before) return;
      untracked(() => {
        this.shownBeforeMore.set(null);
        // Fewer movements means a new course or range started again: nothing to follow.
        if (items.length > before) this.focusAfterMore(items[before].id);
      });
    });
  }

  /** Asks for the next page, remembering where it starts so the focus can follow. */
  loadMore(): void {
    this.shownBeforeMore.set(this.history.items().length);
    this.history.loadMore();
  }

  /**
   * Keyboard and screen reader users land on the first movement "Ver más" brought, instead of the
   * top of the page when the button goes away with the last page. A movement of a day the recent
   * view leaves out cannot take it: then the button keeps it, or the list title once it is gone.
   */
  private focusAfterMore(id: string): void {
    afterNextRender(
      () => {
        const host = this.host.nativeElement;
        const row = [...host.querySelectorAll<HTMLElement>('[data-movement]')].find(
          candidate => candidate.dataset['movement'] === id,
        );
        if (row) row.focus();
        else if (this.moreButton()) this.moreButton()?.focus();
        else host.querySelector<HTMLElement>('#my-credits-history')?.focus();
      },
      { injector: this.injector },
    );
  }

  /**
   * Takes one day of the range. The range applies once both days are there, or clears once both
   * are empty; half a range waits without an error, so typing the first day is not a mistake.
   * Until opens on today, so typing Since is enough; without Since, Until on today is no range.
   *
   * Focus never moves here, unlike the professor's explicit "Apply": the range applies as the
   * student types, and each digit of a year already makes a date ("0002-10-25"). Moving focus to
   * the field to fix would send the next digits elsewhere, so a year could not be typed. For the
   * same reason the range applies, and a wrong one is said, only once typing pauses: the error
   * lives in a polite live region that would otherwise speak on every digit.
   */
  setRangeDay(field: 'from' | 'to', value: string): void {
    (field === 'from' ? this.context.from : this.context.to).set(value);
    this.context.rangeError.set(false);
    clearTimeout(this.rangeTimer);
    if (!this.context.halfRange())
      this.rangeTimer = setTimeout(() => this.context.applyRange(), RANGE_APPLY_DELAY_MS);
  }

  /** "Clear filters": back to the most recent days, dropping a range still waiting to apply. */
  clearRange(): void {
    clearTimeout(this.rangeTimer);
    this.context.clearRange();
  }

  credits(amount: CreditAmount): string {
    return formatCreditDecimal(amount.credits, this.i18n.locale());
  }

  /** The posted credits with their sign; an amount the service did not send is no data, not 0. */
  movementAmount(item: StudentCreditMovement): string {
    return item.postedDelta
      ? formatCreditDecimal(item.postedDelta.credits, this.i18n.locale(), item.direction)
      : this.i18n.t('aiCredits.unknown');
  }
}

/** Whether the account moved between two reads: its exact amounts or its unsettled uses. */
function accountChanged(before: StudentCreditSummary, after: StudentCreditSummary): boolean {
  const account = (summary: StudentCreditSummary): string =>
    JSON.stringify([summary.balance, summary.financialQuality.pendingAttempts]);
  return account(before) !== account(after);
}
