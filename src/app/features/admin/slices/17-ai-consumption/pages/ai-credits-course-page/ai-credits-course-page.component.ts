import { NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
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
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

import { timeout } from 'rxjs';

import {
  GenericButton,
  GenericCallout,
  GenericConfirmModal,
  GenericDataItem,
  GenericDataList,
  GenericDataValue,
  GenericDisclosure,
  GenericEmptyState,
  GenericInput,
  GenericSectionCard,
  GenericSkeleton,
  GenericStat,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { AppDateTimePipe, RegionalFormatService } from '../../../../../../core/format';
import { ApiError } from '../../../../../../core/models/problem-details.model';
import { PageComponent } from '../../../../../../core/layout/page/page.component';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import { ToastService } from '../../../../../../core/services/toast.service';
import { pollEvery } from '../../../../../../core/utils/poll-every';
import { ErrorStateComponent } from '../../../../../../core/ui/error-state/error-state.component';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import {
  creditRangeIsValid,
  formatCreditDecimal,
  hasCreditFraction,
  hasCreditValue,
} from '../../../../../../shared/ai-credits/data-access/ai-credit-format';
import type { CreditAmount } from '../../../../../../shared/ai-credits/data-access/ai-credit.models';

import { CoursePickerComponent } from '../../../../ui/course-picker/course-picker.component';
import { AdminCourseCatalogService } from '../../../../data-access/admin-course-catalog.service';
import { cohortStatusAndDates } from '../../../16-teacher-panel/data-access/teacher-panel.view';
import {
  AdminCourseCreditQuery,
  AdminCourseCreditSummary,
  AdminCreditPolicy,
  CourseCreditCosts,
  CourseCreditGroup,
} from '../../data-access/admin-ai-credit.models';
import {
  ADMIN_CREDIT_BALANCE_KEYS,
  costIsUnpriced,
  creditBalanceIsZero,
  creditFinanceDiscrepancies,
  creditUsdText,
} from '../../data-access/admin-ai-credit-format';
import { AdminAiCreditsService } from '../../data-access/admin-ai-credits.service';
import { AiConsumptionService } from '../../data-access/ai-consumption.service';
import {
  AdminCourseBudgetSnapshot,
  AdminCourseCreditPool,
  CourseBudgetChange,
} from '../../data-access/admin-course-budget.models';
import {
  courseBudgetChanged,
  courseBudgetReadsMatch,
  normalizeCourseBudgetUsd,
} from '../../data-access/course-budget-edit';
import { formatUsd, sameUsdAmount } from '../../data-access/decimal-usd';
import { domainLabel } from '../../data-access/ai-domain-labels';
import { ConsumptionProblem, toConsumptionProblem } from '../../data-access/consumption-error';
import { AI_CONSUMPTION_HELP_TOPICS } from '../../help-topics';
import { AdminCreditAmountComponent } from '../../ui/admin-credit-amount/admin-credit-amount.component';
import { AdminCreditTokenUsageComponent } from '../../ui/admin-credit-token-usage/admin-credit-token-usage.component';
import { ConsumptionPageHeadComponent } from '../../ui/consumption-page-head/consumption-page-head.component';
import { ConsumptionStateComponent } from '../../ui/consumption-state/consumption-state.component';
import { CourseBudgetEditorComponent } from '../../ui/course-budget-editor/course-budget-editor.component';

/** `409` of a total change in a course whose teachers contribute; nothing was written. */
const CONTRIBUTIONS_MANAGED = 'economic_contract_upgrade_required';

/**
 * Milliseconds between the silent reads of the course pool and accounts (`pollEvery`: no button,
 * no message), the same as the course credit pages: a top-up a teacher makes shows up by itself.
 */
export const ADMIN_CREDITS_POLL_MS = 15_000;

/** The contract `code` of a failure, whether the auth interceptor wrapped it or not. */
function problemCode(error: unknown): string | null {
  if (error instanceof ApiError) return error.code;
  if (!(error instanceof HttpErrorResponse)) return null;
  const body: unknown = error.error;
  return typeof body === 'object' &&
    body !== null &&
    'code' in body &&
    typeof body.code === 'string'
    ? body.code
    : null;
}

type BudgetPhase =
  | 'idle'
  | 'opening'
  | 'editing'
  | 'reviewing'
  | 'confirming'
  | 'saving'
  | 'reconciling'
  | 'uncertain';

/** Values that must be replaced by completed new requests before a review can continue. */
interface BudgetRead {
  readonly purpose: 'opening' | 'reviewing' | 'reconciling';
  readonly course: string;
  readonly budget: AdminCourseBudgetSnapshot | undefined;
  readonly pool: AdminCourseCreditPool | undefined;
  readonly budgetError: unknown;
  readonly poolError: unknown;
}

/** One feature of the course, as the table lists it. */
interface FeatureRow extends GenericTableRow {
  [key: string]: string;
  key: string;
  feature: string;
  label: string;
  attempts: string;
  tokens: string;
  cost: string;
}

/**
 * Course Credits screen and the routed physical usage detail of Course Consumption.
 * Credits shows the current course budget and student balances. The usage detail shows the
 * physical usage of the selected period, in total and by feature. Both URLs keep the course.
 *
 * - The recorded totals of the answer are not shown: they are already inside the balance, and the
 *   admin supervises the course, not each settlement.
 *
 * - The balance is current: the period only filters the physical usage.
 * - The conversion is said in one line from the summary itself; the full policy (formula) is read
 *   only when its disclosure opens, since every read is audited.
 * - There is no refresh button: the summary is read again when the course or the period changes,
 *   and a failure offers its own retry.
 * - Nothing is computed: amounts are the decimal strings the service sent, null is unknown.
 */
@Component({
  selector: 'app-ai-credits-course-page',
  imports: [
    ConsumptionPageHeadComponent,
    AppDateTimePipe,
    NgTemplateOutlet,
    GenericButton,
    PageComponent,
    GenericCallout,
    GenericConfirmModal,
    GenericDataList,
    GenericDataValue,
    GenericDisclosure,
    GenericEmptyState,
    GenericInput,
    GenericSectionCard,
    GenericSkeleton,
    GenericStat,
    GenericTable,
    GenericTableCell,
    GenericTitle,
    HelpHintComponent,
    CoursePickerComponent,
    ConsumptionStateComponent,
    AdminCreditAmountComponent,
    AdminCreditTokenUsageComponent,
    TPipe,
    ErrorStateComponent,
    CourseBudgetEditorComponent,
  ],
  templateUrl: './ai-credits-course-page.component.html',
  styleUrl: './ai-credits-course-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AiCreditsCoursePageComponent {
  protected readonly i18n = inject(I18nPort);
  private readonly format = inject(RegionalFormatService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(AdminAiCreditsService);
  private readonly commands = inject(AiConsumptionService);
  private readonly permissions = inject(PermissionsService);
  private readonly catalog = inject(AdminCourseCatalogService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  readonly usageDetail = this.route.snapshot.data?.['usageDetail'] === true;

  protected readonly help = AI_CONSUMPTION_HELP_TOPICS;
  protected readonly balanceKeys = ADMIN_CREDIT_BALANCE_KEYS;

  /** Course on display; empty until the admin picks one. */
  readonly courseCohortId = signal(
    this.route.snapshot.paramMap?.get('courseId') ??
      this.route.snapshot.queryParamMap.get('course') ??
      '',
  );

  private readonly budget = this.service.budgetResource(() =>
    this.usageDetail ? '' : this.courseCohortId(),
  );
  private readonly pool = this.service.poolResource(() =>
    this.usageDetail ? '' : this.courseCohortId(),
  );
  readonly budgetPhase = signal<BudgetPhase>('idle');
  readonly budgetEditorOpen = signal(false);
  readonly budgetDirty = signal(false);
  readonly budgetInitialTotal = signal('0.0000');
  readonly budgetNotice = signal('');
  readonly budgetMinimum = signal<string | null>(null);
  readonly budgetChange = signal<CourseBudgetChange | null>(null);
  readonly budgetDiscardOpen = signal(false);
  private readonly budgetBaseline = signal<AdminCourseBudgetSnapshot | null>(null);
  private readonly budgetRead = signal<BudgetRead | null>(null);
  private leaveDecision: ((allow: boolean) => void) | null = null;

  readonly budgetLoading = computed(() => this.budget.isLoading() || this.pool.isLoading());
  readonly budgetData = computed(() => (this.budget.hasValue() ? this.budget.value() : undefined));
  readonly budgetPool = computed(() => (this.pool.hasValue() ? this.pool.value() : undefined));
  readonly budgetReady = computed(
    () =>
      !this.budget.error() &&
      !this.pool.error() &&
      courseBudgetReadsMatch(this.courseCohortId(), this.budgetData(), this.budgetPool()),
  );
  readonly budgetProblem = computed(
    () =>
      !!this.budget.error() ||
      !!this.pool.error() ||
      (!this.budgetLoading() && !!this.budgetData() && !!this.budgetPool() && !this.budgetReady()),
  );
  readonly budgetBusy = computed(() =>
    ['opening', 'reviewing', 'saving', 'reconciling'].includes(this.budgetPhase()),
  );
  readonly budgetLocked = computed(
    () =>
      this.budgetBusy() ||
      ['confirming', 'uncertain'].includes(this.budgetPhase()) ||
      !this.permissions.can('manageCourseAiBudget'),
  );
  readonly budgetCourseLabel = computed(() => {
    this.i18n.lang();
    const course = this.catalog.entries().find(entry => entry.id === this.courseCohortId());
    if (!course?.name) return '';
    const context = cohortStatusAndDates(course, this.i18n.locale(), this.i18n, this.format);
    return `${course.name} · ${context}`;
  });
  readonly budgetWritable = computed(
    () =>
      this.permissions.can('manageCourseAiBudget') &&
      !!this.budgetCourseLabel() &&
      this.catalog.state() === 'ready',
  );
  readonly budgetTotalText = computed(() => {
    this.i18n.lang();
    const value = this.budgetData();
    return value ? formatUsd(value.totalUsd, this.i18n.locale()) : '—';
  });
  readonly budgetTotalCredits = computed(() => {
    this.i18n.lang();
    const value = this.budgetPool();
    return value
      ? this.i18n.t('admin.aiConsumption.credits.budget.credits', {
          amount: formatCreditDecimal(value.total.credits, this.i18n.locale()),
        })
      : '';
  });
  /** Version of the total and when it was set, as the service sent them; the author stays out. */
  readonly budgetRevision = computed(() => {
    this.i18n.lang();
    const value = this.budgetData();
    return value?.updatedAt && value.version > 0
      ? this.i18n.t('admin.aiConsumption.credits.budget.revision', {
          version: value.version,
          date: this.format.dateTime(value.updatedAt),
        })
      : '';
  });
  readonly budgetDistributable = computed(() => {
    this.i18n.lang();
    return formatCreditDecimal(this.budgetPool()?.distributableCredits ?? '', this.i18n.locale());
  });
  readonly budgetNegative = computed(
    () => this.budgetReady() && (this.budgetPool()?.available.exactCredits ?? '').startsWith('-'),
  );
  /** Configured on purpose at zero: unlike "no budget", the course has one, with nothing to share. */
  readonly budgetZero = computed(() => {
    const pool = this.budgetPool();
    return this.budgetReady() && !!pool?.configured && !hasCreditValue(pool.total.exactCredits);
  });
  /** The pool as the service sent it; the available amount may be negative and is never rebuilt. */
  readonly budgetPoolDetail = computed<GenericDataItem[]>(() => {
    this.i18n.lang();
    const pool = this.budgetPool();
    if (!pool) return [];
    const locale = this.i18n.locale();
    const key = (name: string): string =>
      this.i18n.t(`admin.aiConsumption.credits.budget.pool.${name}`);
    const amount = (value: CreditAmount): string => {
      const shown = formatCreditDecimal(value.credits, locale);
      return hasCreditFraction(value.exactCredits)
        ? this.i18n.t('admin.aiConsumption.credits.budget.pool.exact', {
            value: shown,
            exact: formatCreditDecimal(value.exactCredits, locale),
          })
        : shown;
    };
    return [
      { label: key('allocated'), value: amount(pool.allocated) },
      {
        key: 'committed',
        label: key('committed'),
        value: amount(pool.committedOutsideAllocations),
      },
      { key: 'available', label: key('available'), value: amount(pool.available), wide: true },
    ];
  });
  readonly budgetAuditDetail = computed<GenericDataItem[]>(() => {
    this.i18n.lang();
    const pool = this.budgetPool();
    if (!pool) return [];
    const key = (name: string): string =>
      this.i18n.t(`admin.aiConsumption.credits.budget.pool.${name}`);
    return [
      { label: key('version'), value: String(pool.version) },
      {
        label: key('asOf'),
        value: this.format.dateTime(pool.asOf),
      },
    ];
  });
  readonly budgetConfirmation = computed<GenericDataItem[]>(() => {
    this.i18n.lang();
    const change = this.budgetChange();
    if (!change) return [];
    const prefix = 'admin.aiConsumption.credits.budget.';
    return [
      { label: this.i18n.t(prefix + 'course'), value: this.budgetCourseLabel() },
      {
        label: this.i18n.t(prefix + 'currentTotal'),
        value:
          change.previousVersion === 0
            ? this.i18n.t(prefix + 'notConfigured')
            : formatUsd(change.previousTotalUsd, this.i18n.locale()),
      },
      {
        label: this.i18n.t(prefix + 'newTotal'),
        value: formatUsd(change.totalUsd, this.i18n.locale()),
      },
      { label: this.i18n.t(prefix + 'reason'), value: change.reason },
    ];
  });

  /** Days typed in the period form, applied only when valid. */
  readonly fromDraft = signal('');
  readonly toDraft = signal('');
  /** Whether the typed period is invalid; shown after "Aplicar". */
  readonly rangeError = signal(false);
  /** Period applied to the summary; empty lets the service use the current month. */
  readonly range = signal<{ from?: string; to?: string }>({});

  /** Whether the policy disclosure was opened: the full policy is read only then. */
  readonly policyOpen = signal(false);

  readonly query = computed<AdminCourseCreditQuery | undefined>(() => {
    const courseCohortId = this.courseCohortId();
    return courseCohortId ? { courseCohortId, ...this.range() } : undefined;
  });

  private readonly summary = this.service.courseSummaryResource(() => this.query());

  /**
   * The summary of the course on display. A failure hides it: a read that failed must not show an
   * earlier balance as the current one.
   */
  readonly summaryData = computed<AdminCourseCreditSummary | undefined>(() => {
    if (this.summary.error() || !this.summary.hasValue()) {
      return undefined;
    }
    const value = this.summary.value();
    return value?.courseCohortId === this.courseCohortId() ? value : undefined;
  });

  readonly summaryLoading = computed(() => this.summary.isLoading());
  readonly summaryProblem = computed<ConsumptionProblem | null>(() => {
    const error = this.summary.error();
    return error ? toConsumptionProblem(error) : null;
  });

  /** Required financial amounts that arrived as null: a contract discrepancy, never a zero. */
  readonly discrepancies = computed(() => {
    const summary = this.summaryData();
    return summary ? creditFinanceDiscrepancies(summary.financial) : [];
  });

  /** Whether no student of the course has an economic account yet. */
  readonly noAccounts = computed(() => this.summaryData()?.financial.studentAccounts === 0);

  /** Unknown or missing amounts never count as a zero balance. */
  readonly balanceIsZero = computed(() => {
    const summary = this.summaryData();
    return !!summary && creditBalanceIsZero(summary.financial.balance);
  });

  /** Quality warnings that apply, shown even while the breakdown is closed. */
  readonly qualityWarnings = computed(() => {
    const quality = this.summaryData()?.financial.financialQuality;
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
      warnings.push({ key: 'pending', count: quality.pendingAttempts });
    }
    return warnings;
  });

  /**
   * Physical cost of the period: the full one, the known part marked incomplete, or "unpriced"
   * when no attempt could be priced (a known part of zero is not a cost of zero).
   */
  readonly physicalCost = computed(() => {
    this.i18n.lang();
    const costs = this.summaryData()?.physical.totals.costs;
    if (!costs) {
      return null;
    }
    if (costIsUnpriced(costs)) {
      return {
        value: this.i18n.t('admin.aiConsumption.credits.course.costUnpriced'),
        complete: false,
        unpriced: true,
      };
    }
    const unknown = this.i18n.t('admin.aiConsumption.credits.amount.unknown');
    return costs.costUsd !== null
      ? {
          value: creditUsdText(costs.costUsd, this.i18n.locale(), unknown),
          complete: true,
          unpriced: false,
        }
      : {
          value: creditUsdText(costs.knownCostUsd, this.i18n.locale(), unknown),
          complete: false,
          unpriced: false,
        };
  });

  /** The features of the course with usage, as the service listed them. */
  readonly features = computed<FeatureRow[]>(() => {
    this.i18n.lang();
    const groups = this.summaryData()?.physical.domains ?? [];
    return groups.map(group => this.featureRow(group));
  });

  /** The conversion in one line, from the summary; a hint to open the policy before it arrives. */
  readonly policySummary = computed(() => {
    this.i18n.lang();
    const policy = this.summaryData()?.policy;
    return policy
      ? this.i18n.t('admin.aiConsumption.credits.policy.conversionValue', {
          factor: formatCreditDecimal(policy.factor, this.i18n.locale()),
        })
      : this.i18n.t('admin.aiConsumption.credits.policy.summary');
  });

  /** Columns of the features table: the numbers right-aligned, as on the Funcionalidades screen. */
  protected readonly featureColumns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    const header = (key: string): string =>
      this.i18n.t('admin.aiConsumption.credits.course.columns.' + key);
    return [
      { key: 'feature', header: header('feature') },
      { key: 'attempts', header: header('attempts'), align: 'right' },
      { key: 'tokens', header: header('tokens'), align: 'right' },
      { key: 'cost', header: header('cost'), align: 'right' },
    ];
  });

  // ── Policy ──
  private readonly policy = this.service.policyResource(() => this.policyOpen());
  readonly policyData = computed<AdminCreditPolicy | undefined>(() =>
    this.policy.error() || !this.policy.hasValue() ? undefined : this.policy.value(),
  );
  readonly policyLoading = computed(() => this.policy.isLoading());
  readonly policyProblem = computed<ConsumptionProblem | null>(() => {
    const error = this.policy.error();
    return error ? toConsumptionProblem(error) : null;
  });

  constructor() {
    if (this.usageDetail) this.catalog.ensureLoaded();
    this.destroyRef.onDestroy(() => this.leaveDecision?.(false));
    effect(() => {
      this.courseCohortId();
      untracked(() => this.resetBudgetEditor());
    });
    effect(() => {
      const read = this.budgetRead();
      if (read?.course !== this.courseCohortId() || this.budgetLoading()) return;
      const budgetError = this.budget.error();
      const poolError = this.pool.error();
      const failed =
        (budgetError !== undefined && budgetError !== read.budgetError) ||
        (poolError !== undefined && poolError !== read.poolError);
      const budget = this.budgetData();
      const pool = this.budgetPool();
      if (failed) {
        untracked(() => this.finishBudgetRead(null));
      } else if (budget && pool && budget !== read.budget && pool !== read.pool) {
        untracked(() => this.finishBudgetRead(this.budgetReady() ? budget : null));
      }
    });
    // The router reuses this screen when only the course changes, so the course follows the URL.
    const courseParams = this.usageDetail ? this.route.paramMap : this.route.queryParamMap;
    courseParams?.pipe(takeUntilDestroyed()).subscribe(params => {
      const course = params.get(this.usageDetail ? 'courseId' : 'course') ?? '';
      if (course !== this.courseCohortId()) this.courseCohortId.set(course);
    });
    // The URL keeps the course, so a reload or a shared link opens the same one.
    effect(() => {
      if (this.usageDetail) return;
      const selectedCourse = this.courseCohortId();
      const course = selectedCourse === '' ? null : selectedCourse;
      untracked(() => {
        const params = this.route.snapshot.queryParamMap;
        // An old link may still carry a student: the screen never shows one, so it is dropped.
        if (params.get('course') !== course || params.has('student')) {
          void this.router.navigate([], {
            relativeTo: this.route,
            queryParams: { course, student: null },
            queryParamsHandling: 'merge',
            replaceUrl: true,
          });
        }
      });
    });
    pollEvery(() => this.refreshInBackground(), {
      intervalMs: ADMIN_CREDITS_POLL_MS,
      isBusy: () => this.budgetLoading() || this.summaryLoading(),
    });
  }

  /**
   * Teachers top up while the admin looks at the course: the pool and the accounts are read again,
   * keeping what is on screen meanwhile. The budget waits while it is being edited or a write is
   * being checked, so a draft or a confirmation never moves under the admin; a denial stops asking.
   */
  private refreshInBackground(): void {
    const course = this.courseCohortId();
    if (!course) return;
    if (
      !this.usageDetail &&
      this.budgetPhase() === 'idle' &&
      !this.budgetEditorOpen() &&
      !deniedRead(this.budget.error()) &&
      !deniedRead(this.pool.error())
    ) {
      this.budget.reload();
      this.pool.reload();
    }
    if (this.query() && !deniedRead(this.summary.error())) this.summary.reload();
  }

  /**
   * Picks a course.
   *
   * @param courseCohortId course picked; empty for none.
   */
  selectCourse(courseCohortId: string): void {
    if (courseCohortId === this.courseCohortId()) return;
    if (this.budgetBusy()) {
      if (this.budgetPhase() === 'saving') this.budgetNotice.set('leaveBlocked');
      return;
    }
    // The editor is reset once, by the effect that follows the course.
    if (!this.budgetDirty() && !this.budgetChange()) {
      this.courseCohortId.set(courseCohortId);
    } else {
      void this.canLeave().then(allow => {
        if (allow) this.courseCohortId.set(courseCohortId);
      });
    }
  }

  /**
   * Uses the shared route guard; query changes also run it on this route. Only a write in flight
   * holds the admin: it ends within its timeout and its result must be seen. A read has no
   * timeout, so it never traps the screen; at most the draft is offered for discarding.
   */
  canLeave(): Promise<boolean> {
    if (this.budgetPhase() === 'saving') {
      this.budgetNotice.set('leaveBlocked');
      return Promise.resolve(false);
    }
    if (this.budgetPhase() === 'confirming') this.cancelBudgetConfirmation();
    if (!this.budgetDirty() && !this.budgetChange()) return Promise.resolve(true);
    if (this.leaveDecision) return Promise.resolve(false);
    this.budgetDiscardOpen.set(true);
    return new Promise(resolve => {
      this.leaveDecision = resolve;
    });
  }

  decideBudgetDiscard(allow: boolean): void {
    this.budgetDiscardOpen.set(false);
    const resolve = this.leaveDecision;
    this.leaveDecision = null;
    if (allow) this.resetBudgetEditor();
    resolve?.(allow);
  }

  cancelBudgetEditor(): void {
    if (this.budgetBusy()) return;
    void this.canLeave().then(allow => {
      if (allow) this.resetBudgetEditor(true);
    });
  }

  openBudgetEditor(): void {
    if (
      !this.budgetWritable() ||
      !this.budgetReady() ||
      this.budgetLoading() ||
      this.budgetEditorOpen()
    )
      return;
    this.beginBudgetRead('opening');
  }

  reloadBudget(): void {
    if (this.budgetBusy()) return;
    if (this.budgetPhase() === 'uncertain') {
      this.beginBudgetRead('reconciling');
    } else {
      this.budget.reload();
      this.pool.reload();
    }
  }

  reviewBudget(draft: { totalUsd: string; reason: string }): void {
    const baseline = this.budgetBaseline();
    if (
      !baseline ||
      this.budgetLocked() ||
      !this.budgetWritable() ||
      baseline.courseCohortId !== this.courseCohortId()
    )
      return;
    // Revalidate the event too: the server remains the final authority.
    const totalUsd = normalizeCourseBudgetUsd(
      draft.totalUsd,
      true,
      this.i18n.locale().startsWith('en'),
    );
    const reason = draft.reason.trim();
    if (totalUsd === null || !reason || reason.length > 500) return;
    this.budgetChange.set(
      Object.freeze({
        courseCohortId: baseline.courseCohortId,
        previousTotalUsd: baseline.totalUsd,
        previousVersion: baseline.version,
        totalUsd,
        reason,
      }),
    );
    this.beginBudgetRead('reviewing');
  }

  cancelBudgetConfirmation(): void {
    if (this.budgetPhase() !== 'confirming') return;
    this.budgetChange.set(null);
    this.budgetPhase.set('editing');
  }

  confirmBudgetChange(): void {
    const change = this.budgetChange();
    const current = this.budgetData();
    if (
      this.budgetPhase() !== 'confirming' ||
      !change ||
      !this.budgetWritable() ||
      change.courseCohortId !== this.courseCohortId()
    )
      return;
    if (
      !this.budgetReady() ||
      current?.version !== change.previousVersion ||
      !sameUsdAmount(current.totalUsd, change.previousTotalUsd)
    ) {
      this.cancelBudgetConfirmation();
      this.budgetNotice.set('changed');
      return;
    }
    this.budgetPhase.set('saving');
    this.commands
      .setCourseBudget(change.courseCohortId, { totalUsd: change.totalUsd, reason: change.reason })
      .pipe(timeout(30_000), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          if (this.budgetChange() !== change || this.courseCohortId() !== change.courseCohortId)
            return;
          this.resetBudgetEditor(true);
          this.toast.success(this.i18n.t('admin.aiConsumption.credits.budget.saved'));
          this.budget.reload();
          this.pool.reload();
          this.reloadSummary();
        },
        error: (error: unknown) => {
          if (this.budgetChange() !== change || this.courseCohortId() !== change.courseCohortId)
            return;
          const problem = toConsumptionProblem(error);
          if (problem.status === 409 && problemCode(error) === CONTRIBUTIONS_MANAGED) {
            // Teachers fund this course: its total is managed by contributions, so a retry
            // with another amount cannot succeed and the editor closes.
            this.resetBudgetEditor(true);
            this.budgetNotice.set('contributionsManaged');
          } else if (problem.status === 0 || problem.status === 408 || problem.status >= 500) {
            this.beginBudgetRead('reconciling');
          } else {
            this.budgetChange.set(null);
            this.budgetPhase.set('editing');
            this.budgetMinimum.set(problem.minimumUsd);
            this.budgetNotice.set(
              problem.status === 401 || problem.status === 403
                ? 'denied'
                : problem.status === 429
                  ? 'rateLimited'
                  : problem.status === 404
                    ? 'notFound'
                    : problem.code === 'invalid_amount' && problem.minimumUsd
                      ? 'minimum'
                      : 'rejected',
            );
          }
        },
      });
  }

  budgetMessage(): string {
    const notice = this.budgetNotice();
    return notice
      ? this.i18n.t('admin.aiConsumption.credits.budget.' + notice, {
          amount: this.budgetMinimum()
            ? formatUsd(this.budgetMinimum() ?? '', this.i18n.locale())
            : '',
        })
      : '';
  }

  private beginBudgetRead(purpose: BudgetRead['purpose']): void {
    this.budgetRead.set({
      purpose,
      course: this.courseCohortId(),
      budget: this.budgetData(),
      pool: this.budgetPool(),
      budgetError: this.budget.error(),
      poolError: this.pool.error(),
    });
    this.budgetNotice.set(purpose === 'reconciling' ? 'checkingResult' : '');
    this.budgetMinimum.set(null);
    this.budgetPhase.set(purpose);
    this.budget.reload();
    this.pool.reload();
  }

  private finishBudgetRead(current: AdminCourseBudgetSnapshot | null): void {
    const read = this.budgetRead();
    if (!read) return;
    this.budgetRead.set(null);
    if (!current) {
      this.budgetPhase.set(
        read.purpose === 'reconciling' ? 'uncertain' : this.budgetEditorOpen() ? 'editing' : 'idle',
      );
      // A failed read is already told by the error state of the budget, with its own retry.
      this.budgetNotice.set(read.purpose === 'reconciling' ? 'uncertain' : '');
      if (read.purpose !== 'reconciling') this.budgetChange.set(null);
      return;
    }
    const change = this.budgetChange();
    if (read.purpose === 'reconciling') {
      if (
        change &&
        current.version > change.previousVersion &&
        sameUsdAmount(current.totalUsd, change.totalUsd)
      ) {
        this.resetBudgetEditor(true);
        this.toast.info(this.i18n.t('admin.aiConsumption.credits.budget.reconciled'));
        this.reloadSummary();
        return;
      }
      // The same version means the write has not landed yet, and it may still land after a
      // timeout or a 5xx: the result stays unknown until the admin checks again.
      if (change?.previousVersion === current.version) {
        this.budgetBaseline.set(current);
        this.budgetPhase.set('uncertain');
        this.budgetNotice.set('uncertain');
        return;
      }
      this.budgetBaseline.set(current);
      this.budgetChange.set(null);
      this.budgetPhase.set('editing');
      this.budgetNotice.set('differentResult');
    } else if (read.purpose === 'opening') {
      this.budgetBaseline.set(current);
      this.budgetInitialTotal.set(current.totalUsd);
      this.budgetEditorOpen.set(true);
      this.budgetPhase.set('editing');
    } else {
      const baseline = this.budgetBaseline();
      this.budgetBaseline.set(current);
      if (!baseline || courseBudgetChanged(baseline, current)) {
        this.budgetChange.set(null);
        this.budgetPhase.set('editing');
        this.budgetNotice.set('changed');
      } else if (
        change &&
        current.version > 0 &&
        sameUsdAmount(current.totalUsd, change.totalUsd)
      ) {
        this.budgetChange.set(null);
        this.budgetPhase.set('editing');
        this.budgetNotice.set('unchanged');
      } else {
        this.budgetPhase.set('confirming');
      }
    }
  }

  private resetBudgetEditor(restoreFocus = false): void {
    this.budgetRead.set(null);
    this.budgetChange.set(null);
    this.budgetBaseline.set(null);
    this.budgetEditorOpen.set(false);
    this.budgetDirty.set(false);
    this.budgetNotice.set('');
    this.budgetMinimum.set(null);
    this.budgetPhase.set('idle');
    if (restoreFocus) {
      afterNextRender(
        () =>
          this.host.nativeElement
            .querySelector<HTMLElement>('[data-budget-action] button')
            ?.focus(),
        { injector: this.injector },
      );
    }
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
    const current = this.range();
    if (current.from !== (from || undefined) || current.to !== (to || undefined)) {
      this.range.set(from && to ? { from, to } : {});
    }
  }

  /** Goes back to the default period. */
  clearRange(): void {
    this.fromDraft.set('');
    this.toDraft.set('');
    this.rangeError.set(false);
    if (this.range().from || this.range().to) {
      this.range.set({});
    }
  }

  /** Reads the summary again after a failure. */
  reloadSummary(): void {
    if (this.query()) {
      this.summary.reload();
    }
  }

  /** Reads the policy again after a failure. */
  retryPolicy(): void {
    this.policy.reload();
  }

  /**
   * The policy as label-value pairs: the conversion with the locale's grouping, the version, the
   * formula and the precision. Rounding implementation details are not part of the admin UI.
   *
   * @param policy policy as the service sent it.
   * @returns the pairs to list.
   */
  policyItems(policy: AdminCreditPolicy): GenericDataItem[] {
    this.i18n.lang();
    const t = (key: string, params?: Record<string, string | number>): string =>
      this.i18n.t('admin.aiConsumption.credits.policy.' + key, params);
    return [
      {
        label: t('conversion'),
        value: t('conversionValue', {
          factor: formatCreditDecimal(policy.factor, this.i18n.locale()),
        }),
      },
      { label: t('version'), value: policy.version },
      { label: t('formula'), value: policy.formula, wide: true },
      { label: t('scale'), value: t('scaleValue', { scale: policy.exactScale }) },
    ];
  }

  private featureRow(group: CourseCreditGroup): FeatureRow {
    const locale = this.i18n.locale();
    const unknown = this.i18n.t('admin.aiConsumption.credits.amount.unknown');
    const numbers = { format: (n: number): string => this.format.number(n) };
    const { usage, costs } = group.totals;
    // A feature the screen does not know, or none at all, keeps a neutral label.
    const label = domainLabel(group.key ?? '', this.i18n);
    return {
      key: group.key ?? '',
      label,
      feature: label,
      attempts: numbers.format(usage.recordedAttempts),
      tokens:
        usage.tokensTotal === null
          ? this.i18n.t('admin.aiConsumption.credits.course.partialValue', {
              value: numbers.format(usage.knownTokensTotal),
            })
          : numbers.format(usage.tokensTotal),
      cost: this.featureCost(costs, locale, unknown),
    };
  }

  /** Cost of a feature: exact, its known part marked incomplete, or unpriced; never a false zero. */
  private featureCost(costs: CourseCreditCosts, locale: string, unknown: string): string {
    if (costIsUnpriced(costs)) {
      return this.i18n.t('admin.aiConsumption.credits.course.costUnpriced');
    }
    return costs.costUsd === null
      ? this.i18n.t('admin.aiConsumption.credits.course.partialValue', {
          value: creditUsdText(costs.knownCostUsd, locale, unknown),
        })
      : creditUsdText(costs.costUsd, locale, unknown);
  }
}

/** Whether a read failed because the session or the permission no longer allows it. */
function deniedRead(error: unknown): boolean {
  if (!error) return false;
  const status = toConsumptionProblem(error).status;
  return status === 401 || status === 403;
}
