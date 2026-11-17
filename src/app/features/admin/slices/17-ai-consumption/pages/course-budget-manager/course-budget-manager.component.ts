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
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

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
  GenericSectionCard,
  GenericSkeleton,
  GenericStat,
} from '@2026-p4-fe/ui';

import { RegionalFormatService } from '../../../../../../core/format';
import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { ApiError } from '../../../../../../core/models/problem-details.model';
import { PermissionsService } from '../../../../../../core/services/permissions.service';
import { ToastService } from '../../../../../../core/services/toast.service';
import { ErrorStateComponent } from '../../../../../../core/ui/error-state/error-state.component';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import { pollEvery } from '../../../../../../core/utils/poll-every';
import {
  formatCreditDecimal,
  hasCreditFraction,
  hasCreditValue,
} from '../../../../../../shared/ai-credits/data-access/ai-credit-format';
import type { CreditAmount } from '../../../../../../shared/ai-credits/data-access/ai-credit.models';
import { AdminAiCreditsService } from '../../data-access/admin-ai-credits.service';
import type {
  AdminCourseBudgetSnapshot,
  AdminCourseCreditPool,
  CourseBudgetChange,
} from '../../data-access/admin-course-budget.models';
import { AiConsumptionService } from '../../data-access/ai-consumption.service';
import { toConsumptionProblem } from '../../data-access/consumption-error';
import {
  courseBudgetChanged,
  courseBudgetReadsMatch,
  normalizeCourseBudgetUsd,
} from '../../data-access/course-budget-edit';
import { formatUsd, sameUsdAmount } from '../../data-access/decimal-usd';
import { AI_CONSUMPTION_HELP_TOPICS } from '../../help-topics';
import { CourseBudgetEditorComponent } from '../../ui/course-budget-editor/course-budget-editor.component';

/** `409` of a total change in a course whose teachers contribute; nothing was written. */
const CONTRIBUTIONS_MANAGED = 'economic_contract_upgrade_required';

/**
 * Milliseconds between the silent reads of the course budget and pool (`pollEvery`: no button, no
 * message), the same as the course credit pages: a top-up a teacher makes shows up by itself.
 */
export const COURSE_BUDGET_POLL_MS = 15_000;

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

/** Whether a read failed because the session or the permission no longer allows it. */
function deniedRead(error: unknown): boolean {
  if (!error) return false;
  const status = toConsumptionProblem(error).status;
  return status === 401 || status === 403;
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

/**
 * The student credit budget of one course: its absolute USD total, the credit pool it gives and
 * the safe way to configure or replace it. The same component serves Backoffice → Consumo de IA →
 * Créditos and Curso → IA → Créditos, so both routes write the budget the same way.
 *
 * - The total replaces the current one; it is never added to it.
 * - A change is reviewed against a fresh read, confirmed, and checked again when its answer is
 *   lost (timeout, network, 5xx): it is never sent twice blindly.
 * - Only `manageCourseAiBudget` writes; the cohort's own write membership plays no part.
 * - In MANAGED the legacy total still writes (llm-service turns a raise into an institutional
 *   source and a cut into a withdrawal of free capacity). It is refused (409
 *   `economic_contract_upgrade_required`) only once a teacher contribution is approved: the editor
 *   is not offered when that is known (`teacherFunded`) or after the service said so.
 */
@Component({
  selector: 'app-course-budget-manager',
  imports: [
    TPipe,
    GenericButton,
    GenericCallout,
    GenericConfirmModal,
    GenericDataList,
    GenericDataValue,
    GenericDisclosure,
    GenericEmptyState,
    GenericSectionCard,
    GenericSkeleton,
    GenericStat,
    ErrorStateComponent,
    HelpHintComponent,
    CourseBudgetEditorComponent,
  ],
  templateUrl: './course-budget-manager.component.html',
  styleUrl: './course-budget-manager.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseBudgetManagerComponent {
  /** Course cohort whose budget is shown; empty shows nothing. */
  readonly cohortId = input('');
  /** Name of the course as the confirmation says it; writing waits until it is known. */
  readonly courseLabel = input('');
  /** The course economy reads MANAGED: the editor stays, with a note on what a change does. */
  readonly managed = input(false);
  /**
   * MANAGED with an approved teacher contribution, as the funding sources say: the total is then
   * managed by contributions, so the editor is not offered. Unknown counts as false.
   */
  readonly teacherFunded = input(false);
  /** Cohort whose total change the service refused because teachers fund it. */
  private readonly refusedCohort = signal<string | null>(null);
  /** The total is managed by contributions here: known from the sources or from the service. */
  readonly lockedByContributions = computed(
    () => this.teacherFunded() || this.refusedCohort() === this.cohortId(),
  );
  /** A change was applied (saved or found applied after a lost answer). */
  readonly saved = output<void>();

  protected readonly i18n = inject(I18nPort);
  private readonly format = inject(RegionalFormatService);
  private readonly service = inject(AdminAiCreditsService);
  private readonly commands = inject(AiConsumptionService);
  private readonly permissions = inject(PermissionsService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly help = AI_CONSUMPTION_HELP_TOPICS;

  private readonly budget = this.service.budgetResource(() => this.cohortId());
  private readonly pool = this.service.poolResource(() => this.cohortId());
  readonly budgetPhase = signal<BudgetPhase>('idle');
  readonly budgetEditorOpen = signal(false);
  readonly budgetDirty = signal(false);
  /** A draft or a reviewed change the admin would lose: the one condition every leave check uses. */
  readonly dirty = computed(() => this.budgetDirty() || !!this.budgetChange());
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
      courseBudgetReadsMatch(this.cohortId(), this.budgetData(), this.budgetPool()),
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
  /** Whether switching course or leaving needs a check: a write, a check, a draft or a change. */
  readonly needsLeaveCheck = computed(() => this.budgetBusy() || this.dirty());
  /** Computed, so a permission snapshot that arrives later still decides it. */
  readonly canManage = computed(() => this.permissions.can('manageCourseAiBudget'));
  readonly budgetLocked = computed(
    () =>
      this.budgetBusy() ||
      ['confirming', 'uncertain'].includes(this.budgetPhase()) ||
      !this.canManage(),
  );
  readonly budgetWritable = computed(
    () => this.canManage() && !!this.courseLabel() && !this.lockedByContributions(),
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
      { label: key('asOf'), value: this.format.dateTime(pool.asOf) },
    ];
  });
  readonly budgetConfirmation = computed<GenericDataItem[]>(() => {
    this.i18n.lang();
    const change = this.budgetChange();
    if (!change) return [];
    const prefix = 'admin.aiConsumption.credits.budget.';
    return [
      { label: this.i18n.t(prefix + 'course'), value: this.courseLabel() },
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

  constructor() {
    this.destroyRef.onDestroy(() => this.leaveDecision?.(false));
    effect(() => {
      this.cohortId();
      untracked(() => this.resetBudgetEditor());
    });
    effect(() => {
      const read = this.budgetRead();
      if (read?.course !== this.cohortId() || this.budgetLoading()) return;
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
    pollEvery(() => this.refresh(), {
      intervalMs: COURSE_BUDGET_POLL_MS,
      isBusy: () => this.budgetLoading(),
    });
  }

  /**
   * Teachers top up while the admin looks at the course: the budget and the pool are read again,
   * keeping what is on screen meanwhile, by the polling or when the host knows something changed.
   * Nothing is read while the budget is being edited or a write is being checked, so a draft or a
   * confirmation never moves under the admin; a denial stops asking.
   */
  refresh(): void {
    if (
      this.cohortId() &&
      this.budgetPhase() === 'idle' &&
      !this.budgetEditorOpen() &&
      !deniedRead(this.budget.error()) &&
      !deniedRead(this.pool.error())
    ) {
      this.budget.reload();
      this.pool.reload();
    }
  }

  /**
   * Whether the host may switch to another course now. A write in flight blocks it (and says so);
   * a draft or a reviewed change asks first.
   *
   * @returns false while a write or a check is running; otherwise the answer of `canLeave`.
   */
  confirmSwitch(): Promise<boolean> {
    if (this.budgetBusy()) {
      if (this.budgetPhase() === 'saving') this.budgetNotice.set('leaveBlocked');
      return Promise.resolve(false);
    }
    return this.canLeave();
  }

  /**
   * For the route guard of the host. Only a write in flight holds the admin: it ends within its
   * timeout and its result must be seen. A read has no timeout, so it never traps the screen; at
   * most the draft is offered for discarding.
   */
  canLeave(): Promise<boolean> {
    if (this.budgetPhase() === 'saving') {
      this.budgetNotice.set('leaveBlocked');
      return Promise.resolve(false);
    }
    if (this.budgetPhase() === 'confirming') this.cancelBudgetConfirmation();
    if (!this.dirty()) return Promise.resolve(true);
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
      baseline.courseCohortId !== this.cohortId()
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
      change.courseCohortId !== this.cohortId()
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
          if (this.budgetChange() !== change || this.cohortId() !== change.courseCohortId) return;
          this.resetBudgetEditor(true);
          this.toast.success(this.i18n.t('admin.aiConsumption.credits.budget.saved'));
          this.budget.reload();
          this.pool.reload();
          this.saved.emit();
        },
        error: (error: unknown) => {
          if (this.budgetChange() !== change || this.cohortId() !== change.courseCohortId) return;
          const problem = toConsumptionProblem(error);
          if (problem.status === 409 && problemCode(error) === CONTRIBUTIONS_MANAGED) {
            // Teachers fund this course: its total is managed by contributions, so a retry
            // with another amount cannot succeed and the editor closes.
            this.resetBudgetEditor(true);
            this.refusedCohort.set(change.courseCohortId);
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
      course: this.cohortId(),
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
        this.saved.emit();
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
}
