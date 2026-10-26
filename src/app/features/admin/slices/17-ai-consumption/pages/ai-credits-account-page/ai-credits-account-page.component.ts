import { DatePipe, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericDisclosure,
  GenericEmptyState,
  GenericInput,
  GenericTabItem,
  GenericTabs,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { creditRangeIsValid } from '../../../../../../shared/ai-credits/data-access/ai-credit-format';
import { SearchableSelectComponent } from '../../../../../../shared/ui/searchable-select/searchable-select.component';
import { getParticipantDisplayName } from '../../../../../courses/data-access/cohort-participant.models';
import { CourseAiConsumptionService } from '../../../../../courses/data-access/course-ai-consumption.service';

import { CoursePickerComponent } from '../../../../ui/course-picker/course-picker.component';
import {
  AdminCreditAccount,
  AdminCreditCallsQuery,
  AdminCreditHistoryQuery,
  AdminCreditHistoryView,
  AdminCreditPolicy,
  AdminCreditRange,
  AdminCreditSummary,
  AdminCreditSummaryQuery,
} from '../../data-access/admin-ai-credit.models';
import {
  ADMIN_CREDIT_BALANCE_KEYS,
  ADMIN_CREDIT_TOTAL_KEYS,
  creditBalanceIsZero,
  creditSummaryDiscrepancies,
  creditUsdText,
} from '../../data-access/admin-ai-credit-format';
import {
  AdminAiCreditCursorStore,
  isCreditAccessDenied,
  sameCreditQuery,
} from '../../data-access/admin-ai-credit-cursor.store';
import { AdminAiCreditsService } from '../../data-access/admin-ai-credits.service';
import { ConsumptionProblem, toConsumptionProblem } from '../../data-access/consumption-error';
import { AdminCreditAmountComponent } from '../../ui/admin-credit-amount/admin-credit-amount.component';
import { AdminCreditTokenUsageComponent } from '../../ui/admin-credit-token-usage/admin-credit-token-usage.component';
import { ConsumptionStateComponent } from '../../ui/consumption-state/consumption-state.component';
import { CreditAccountStatusComponent } from '../../ui/credit-account-status/credit-account-status.component';
import { CreditCallsListComponent } from '../../ui/credit-calls-list/credit-calls-list.component';
import { CreditCursorFrameComponent } from '../../ui/credit-cursor-frame/credit-cursor-frame.component';
import {
  CreditDetail,
  CreditDetailDrawerComponent,
} from '../../ui/credit-detail-drawer/credit-detail-drawer.component';
import { CreditMovementsListComponent } from '../../ui/credit-movements-list/credit-movements-list.component';

/** Lists of the screen: the two views of the history and the technical detail. */
type CreditList = 'MOVEMENTS' | 'RESERVATIONS' | 'EVENTS' | 'CALLS';

/** Tabs of the history on the main area. */
type MainView = 'MOVEMENTS' | 'RESERVATIONS';

/** Tabs of the technical detail. */
type TechnicalView = 'EVENTS' | 'CALLS';

const TABS_PREFIX = 'ai-credits-history-tabs';
const TECHNICAL_TABS_PREFIX = 'ai-credits-technical-tabs';

/**
 * "Créditos" screen of the AI consumption group: one student account in one course, as the ADMIN
 * credit reads of the llm-service answer it. The contract has no account list, so the admin picks
 * the course and then a student of its roster (Courses). The URL keeps both.
 *
 * - The summary is current: the period only filters its physical usage.
 * - The history (movements and reservations) and the technical detail (events and physical
 *   attempts) each keep their own cursor and are asked for only when shown: every read is audited.
 * - There is no refresh button: the reads run again when the account or the period changes or
 *   the page opens again, and every failure offers its own retry.
 * - Nothing is computed: amounts are the decimal strings the service sent, null is unknown.
 */
@Component({
  selector: 'app-ai-credits-account-page',
  imports: [
    DatePipe,
    GenericButton,
    GenericCallout,
    GenericDisclosure,
    GenericEmptyState,
    GenericInput,
    GenericTabs,
    GenericTitle,
    CoursePickerComponent,
    SearchableSelectComponent,
    ConsumptionStateComponent,
    NgTemplateOutlet,
    CreditAccountStatusComponent,
    AdminCreditAmountComponent,
    AdminCreditTokenUsageComponent,
    CreditCursorFrameComponent,
    CreditMovementsListComponent,
    CreditCallsListComponent,
    CreditDetailDrawerComponent,
    TPipe,
  ],
  providers: [AdminAiCreditCursorStore],
  templateUrl: './ai-credits-account-page.component.html',
  styleUrl: './ai-credits-account-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AiCreditsAccountPageComponent {
  protected readonly i18n = inject(I18nPort);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(AdminAiCreditsService);
  protected readonly cursors = inject(AdminAiCreditCursorStore);

  protected readonly balanceKeys = ADMIN_CREDIT_BALANCE_KEYS;
  protected readonly totalKeys = ADMIN_CREDIT_TOTAL_KEYS;
  protected readonly tabsPrefix = TABS_PREFIX;
  protected readonly technicalTabsPrefix = TECHNICAL_TABS_PREFIX;

  /** Course of the account; empty until the admin picks one. */
  readonly courseCohortId = signal(this.route.snapshot.queryParamMap.get('course') ?? '');
  /** Student of the account; empty until the admin picks one. */
  readonly studentId = signal(this.route.snapshot.queryParamMap.get('student') ?? '');

  /** Days typed in the period form, applied only when valid. */
  readonly fromDraft = signal('');
  readonly toDraft = signal('');
  /** Whether the typed period is invalid; shown after "Aplicar". */
  readonly rangeError = signal(false);
  /** Period applied to every read; empty lets each read use its own default. */
  readonly range = signal<AdminCreditRange>({});

  /** Tab of the history on display. */
  readonly mainView = signal<MainView>('MOVEMENTS');
  /** Whether the technical detail is open, and its tab. */
  readonly technicalOpen = signal(false);
  readonly technicalView = signal<TechnicalView>('EVENTS');
  /** Attempt whose physical attempts the admin opened from a history row. */
  readonly attemptFilter = signal<string | null>(null);
  /** Whether the policy disclosure was opened: the policy is read only then. */
  readonly policyOpen = signal(false);

  /** Row or attempt in the drawer. */
  readonly detail = signal<CreditDetail | null>(null);

  /** The account, once both halves are picked. */
  readonly account = computed<AdminCreditAccount | undefined>(() => {
    const courseCohortId = this.courseCohortId();
    const studentId = this.studentId();
    return courseCohortId && studentId ? { courseCohortId, studentId } : undefined;
  });

  // ── Roster of the course (Courses), for the student picker ──
  private readonly roster = inject(CourseAiConsumptionService).studentsRosterResource(
    () => this.courseCohortId() || undefined,
  );

  readonly rosterLoading = computed(() => this.roster.isLoading());
  readonly rosterFailed = computed(() => !!this.roster.error());

  /** Students of the course by name; a student without a name is offered as unnamed. */
  readonly studentOptions = computed(() => {
    this.i18n.lang();
    if (this.roster.error() || !this.roster.hasValue()) {
      return [];
    }
    const unnamed = this.i18n.t('admin.aiConsumption.credits.account.unnamedStudent');
    return (this.roster.value()?.students ?? [])
      .filter(student => !!student.userId)
      .map(student => {
        const name = getParticipantDisplayName(student);
        return { value: student.userId, label: name === '—' ? unnamed : name };
      })
      .sort((a, b) => a.label.localeCompare(b.label, this.i18n.locale()));
  });

  /** Whether every page of the roster was read, so its counts are final. */
  private readonly rosterRead = computed(() => {
    if (this.roster.error() || !this.roster.hasValue() || this.roster.isLoading()) {
      return false;
    }
    const roster = this.roster.value();
    return !!roster && roster.pendingPages === 0 && roster.failedPages.length === 0;
  });

  /** Whether the whole roster was read and has no student with an account. */
  readonly rosterEmpty = computed(() => this.rosterRead() && this.studentOptions().length === 0);

  /** Why the student picker is disabled, as a translation key. */
  readonly studentDisabledHint = computed(() => {
    if (!this.courseCohortId()) {
      return 'admin.aiConsumption.credits.account.pickCourseFirst';
    }
    return this.rosterEmpty()
      ? 'admin.aiConsumption.credits.account.noStudentsWithAccount'
      : 'admin.aiConsumption.credits.account.loadingStudents';
  });

  /**
   * What the picker leaves out: pending invitations, whose person has no account yet, and pages of
   * the roster that could not be read.
   */
  readonly studentHint = computed(() => {
    this.i18n.lang();
    if (this.roster.error() || !this.roster.hasValue()) {
      return '';
    }
    const roster = this.roster.value();
    const hints: string[] = [];
    if (roster && roster.failedPages.length > 0) {
      hints.push(this.i18n.t('admin.aiConsumption.credits.account.studentsIncomplete'));
    }
    // A count is said only once every page was read: before that it is not final.
    const invitations = this.rosterRead() ? (roster?.pendingInvitations ?? 0) : 0;
    if (invitations > 0) {
      hints.push(
        this.i18n.t('admin.aiConsumption.credits.account.pendingInvitations', {
          count: invitations,
        }),
      );
    }
    return hints.join(' ');
  });

  /** Name of the student on display. */
  readonly studentName = computed(
    () => this.studentOptions().find(option => option.value === this.studentId())?.label ?? '',
  );

  // ── Summary ──
  readonly summaryQuery = computed<AdminCreditSummaryQuery | undefined>(() => {
    const account = this.account();
    return account && { ...account, ...this.range() };
  });

  private readonly summary = this.service.summaryResource(() => this.summaryQuery());

  /**
   * The summary of the account on display. A failure hides it: a read that failed must not show an
   * earlier balance as the current one.
   */
  readonly summaryData = computed<AdminCreditSummary | undefined>(() => {
    if (this.summary.error() || !this.summary.hasValue()) {
      return undefined;
    }
    const value = this.summary.value();
    const account = this.account();
    const current =
      value?.courseCohortId === account?.courseCohortId && value?.studentId === account?.studentId;
    return account && current ? value : undefined;
  });

  readonly summaryLoading = computed(() => this.summary.isLoading());
  readonly summaryProblem = computed<ConsumptionProblem | null>(() => {
    const error = this.summary.error();
    return error ? toConsumptionProblem(error) : null;
  });

  /** Whether the economic account was never initialized. */
  readonly uninitialized = computed(
    () => this.summaryData()?.availability.initializationStatus === 'UNINITIALIZED',
  );

  /**
   * Whether the amounts can be folded: only for an account never initialized whose amounts are all
   * exactly zero. Any consumption, reservation, debt or other nonzero amount stays in sight.
   */
  readonly foldAmounts = computed(() => {
    const summary = this.summaryData();
    return !!summary && this.uninitialized() && creditBalanceIsZero(summary.balance);
  });

  /** Quality warnings that apply, shown even while the breakdown is closed. */
  readonly qualityWarnings = computed(() => {
    const quality = this.summaryData()?.financialQuality;
    if (!quality) {
      return [];
    }
    const warnings: { key: string; count?: number }[] = [];
    if (quality.hasEstimatedSettlements) {
      warnings.push({ key: 'estimated' });
    }
    if (quality.hasPartialSettlements) {
      warnings.push({ key: 'partial' });
    }
    if (quality.pendingAttempts > 0) {
      warnings.push({ key: 'pendingWarning', count: quality.pendingAttempts });
    }
    return warnings;
  });

  /** Required financial amounts that arrived as null: a contract discrepancy, never a zero. */
  readonly discrepancies = computed(() => {
    const summary = this.summaryData();
    return summary ? creditSummaryDiscrepancies(summary) : [];
  });

  // ── Policy ──
  private readonly policy = this.service.policyResource(() => this.policyOpen());
  readonly policyData = computed(() =>
    this.policy.error() || !this.policy.hasValue() ? undefined : this.policy.value(),
  );
  readonly policyLoading = computed(() => this.policy.isLoading());
  readonly policyProblem = computed<ConsumptionProblem | null>(() => {
    const error = this.policy.error();
    return error ? toConsumptionProblem(error) : null;
  });

  // ── Lists, each asked for only once it is shown for the account and period on display ──
  private readonly shown = signal<{
    context: AdminCreditSummaryQuery | undefined;
    lists: ReadonlySet<CreditList>;
  }>({ context: undefined, lists: new Set() });

  /** The list visible right now. */
  readonly visibleLists = computed<CreditList[]>(() => {
    const lists: CreditList[] = [this.mainView()];
    if (this.technicalOpen()) {
      lists.push(this.technicalView());
    }
    return lists;
  });

  readonly mainList = computed(() => this.cursors.history(this.mainView()));
  readonly eventsList = this.cursors.events;
  readonly callsList = this.cursors.calls;

  protected readonly mainTabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'MOVEMENTS', label: this.i18n.t('admin.aiConsumption.credits.history.movements') },
      {
        id: 'RESERVATIONS',
        label: this.i18n.t('admin.aiConsumption.credits.history.reservations'),
      },
    ];
  });

  protected readonly technicalTabs = computed<GenericTabItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'EVENTS', label: this.i18n.t('admin.aiConsumption.credits.technical.events') },
      { id: 'CALLS', label: this.i18n.t('admin.aiConsumption.credits.technical.calls') },
    ];
  });

  /**
   * Whether any read of the account was denied (401/403). Then nothing personal may stay on screen,
   * the open detail included: the lists empty their rows, and the drawer closes.
   */
  readonly accessDenied = computed(
    () =>
      isCreditAccessDenied(this.summary.error()) ||
      (['MOVEMENTS', 'RESERVATIONS', 'EVENTS'] as const).some(view =>
        this.cursors.history(view).denied(),
      ) ||
      this.cursors.calls.denied(),
  );

  constructor() {
    effect(() => {
      if (this.accessDenied()) {
        untracked(() => this.detail.set(null));
      }
    });
    // A list loads once it is shown. A new account or period forgets the lists shown before:
    // only the visible ones load again.
    effect(() => {
      const context = this.summaryQuery();
      const visible = this.visibleLists();
      untracked(() => {
        const current = this.shown();
        const sameContext = sameCreditQuery(current.context, context);
        const lists = new Set<CreditList>(sameContext ? current.lists : []);
        visible.forEach(list => lists.add(list));
        if (!sameContext || lists.size !== current.lists.size) {
          this.shown.set({ context, lists });
        }
      });
    });
    effect(() => {
      const account = this.account();
      const range = this.range();
      const shown = this.shown().lists;
      const attempt = this.attemptFilter();
      untracked(() => {
        for (const view of ['MOVEMENTS', 'RESERVATIONS', 'EVENTS'] as const) {
          this.cursors
            .history(view)
            .setQuery(
              account && shown.has(view) ? this.historyQuery(account, range, view) : undefined,
            );
        }
        this.cursors.calls.setQuery(
          account && shown.has('CALLS') ? this.callsQuery(account, range, attempt) : undefined,
        );
      });
    });
    // The URL keeps the account, so a reload or a shared link opens the same one.
    effect(() => {
      const course = this.courseCohortId() || null;
      const student = this.studentId() || null;
      untracked(() => {
        const params = this.route.snapshot.queryParamMap;
        if (params.get('course') !== course || params.get('student') !== student) {
          void this.router.navigate([], {
            relativeTo: this.route,
            queryParams: { course, student },
            queryParamsHandling: 'merge',
            replaceUrl: true,
          });
        }
      });
    });
  }

  /**
   * Picks a course; the student of another course is dropped.
   *
   * @param courseCohortId course picked; empty for none.
   */
  selectCourse(courseCohortId: string): void {
    if (courseCohortId === this.courseCohortId()) {
      return;
    }
    this.courseCohortId.set(courseCohortId);
    this.studentId.set('');
    this.attemptFilter.set(null);
    this.detail.set(null);
  }

  /**
   * Picks a student of the course.
   *
   * @param studentId student picked; empty for none.
   */
  selectStudent(studentId: string): void {
    if (studentId === this.studentId()) {
      return;
    }
    this.studentId.set(studentId);
    this.attemptFilter.set(null);
    this.detail.set(null);
  }

  /** Applies the typed period when both days are valid, or both are empty. */
  applyRange(): void {
    const from = this.fromDraft().trim();
    const to = this.toDraft().trim();
    if ((from === '') !== (to === '') || !creditRangeIsValid(from, to)) {
      this.rangeError.set(true);
      return;
    }
    this.rangeError.set(false);
    const next: AdminCreditRange = from && to ? { from, to } : {};
    if (!sameCreditQuery(next, this.range())) {
      this.range.set(next);
    }
  }

  /** Goes back to the default period of each read. */
  clearRange(): void {
    this.fromDraft.set('');
    this.toDraft.set('');
    this.rangeError.set(false);
    if (this.range().from || this.range().to) {
      this.range.set({});
    }
  }

  /**
   * Reads the summary again after a failure. There is no general refresh: the data is read when the
   * account or the period changes, and each list retries on its own.
   */
  reloadSummary(): void {
    if (this.account()) {
      this.summary.reload();
    }
  }

  /**
   * Rounding rules of the policy, each with the amounts it applies to.
   *
   * @param rounding rounding of the policy.
   * @returns one rule per kind of amount.
   */
  roundingRules(rounding: AdminCreditPolicy['rounding']): { target: string; mode: string }[] {
    return [
      { target: 'available', mode: rounding.available },
      { target: 'amounts', mode: rounding.amounts },
      { target: 'debt', mode: rounding.debt },
    ];
  }

  /** Reads the policy again after a failure. */
  retryPolicy(): void {
    this.policy.reload();
  }

  selectMainView(id: string): void {
    this.mainView.set(id === 'RESERVATIONS' ? 'RESERVATIONS' : 'MOVEMENTS');
  }

  selectTechnicalView(id: string): void {
    this.technicalView.set(id === 'CALLS' ? 'CALLS' : 'EVENTS');
  }

  /**
   * Opens the physical attempts of the attempt of a history row.
   *
   * @param attemptId attempt of the row.
   */
  showAttemptCalls(attemptId: string): void {
    this.detail.set(null);
    this.attemptFilter.set(attemptId);
    this.technicalOpen.set(true);
    this.technicalView.set('CALLS');
  }

  /** Shows every physical attempt of the account again. */
  clearAttemptFilter(): void {
    this.attemptFilter.set(null);
  }

  /**
   * Failure of a list, read for the shared state.
   *
   * @param error failure of the list.
   * @returns the failure, or null.
   */
  problemOf(error: unknown): ConsumptionProblem | null {
    return error ? toConsumptionProblem(error) : null;
  }

  /**
   * USD of an amount, every decimal the service sent.
   *
   * @param usd amount in USD; null when unknown.
   * @returns the text to show.
   */
  usd(usd: string | null | undefined): string {
    return creditUsdText(
      usd ?? null,
      this.i18n.locale(),
      this.i18n.t('admin.aiConsumption.credits.amount.unknown'),
    );
  }

  private historyQuery(
    account: AdminCreditAccount,
    range: AdminCreditRange,
    view: AdminCreditHistoryView,
  ): AdminCreditHistoryQuery {
    return { ...account, ...range, view };
  }

  private callsQuery(
    account: AdminCreditAccount,
    range: AdminCreditRange,
    attempt: string | null,
  ): AdminCreditCallsQuery {
    return {
      courseCohortId: account.courseCohortId,
      financialStudentId: account.studentId,
      ...range,
      ...(attempt ? { attemptId: attempt } : {}),
    };
  }
}
