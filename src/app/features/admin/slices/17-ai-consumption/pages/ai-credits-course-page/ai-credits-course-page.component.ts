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
  GenericDataItem,
  GenericDataList,
  GenericDisclosure,
  GenericEmptyState,
  GenericInput,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { RegionalFormatService } from '../../../../../../core/format';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import {
  creditRangeIsValid,
  formatCreditDecimal,
} from '../../../../../../shared/ai-credits/data-access/ai-credit-format';

import { CoursePickerComponent } from '../../../../ui/course-picker/course-picker.component';
import {
  AdminCourseCreditQuery,
  AdminCourseCreditSummary,
  AdminCreditPolicy,
  CourseCreditGroup,
} from '../../data-access/admin-ai-credit.models';
import {
  ADMIN_CREDIT_BALANCE_KEYS,
  creditBalanceIsZero,
  creditFinanceDiscrepancies,
  creditUsdText,
} from '../../data-access/admin-ai-credit-format';
import { AdminAiCreditsService } from '../../data-access/admin-ai-credits.service';
import { domainLabel } from '../../data-access/ai-domain-labels';
import { ConsumptionProblem, toConsumptionProblem } from '../../data-access/consumption-error';
import { AI_CONSUMPTION_HELP_TOPICS } from '../../help-topics';
import { AdminCreditAmountComponent } from '../../ui/admin-credit-amount/admin-credit-amount.component';
import { AdminCreditTokenUsageComponent } from '../../ui/admin-credit-token-usage/admin-credit-token-usage.component';
import { ConsumptionStateComponent } from '../../ui/consumption-state/consumption-state.component';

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
 * "Créditos" screen of the AI consumption group: the credits of one course, never of a student.
 * The admin picks the course; the screen shows its accounts added up by the service (balance and
 * quality) and the physical usage of the period, in total and by feature. The URL keeps the
 * course.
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
    DatePipe,
    NgTemplateOutlet,
    GenericButton,
    GenericCallout,
    GenericDataList,
    GenericDisclosure,
    GenericEmptyState,
    GenericInput,
    GenericTable,
    GenericTableCell,
    GenericTitle,
    HelpHintComponent,
    CoursePickerComponent,
    ConsumptionStateComponent,
    AdminCreditAmountComponent,
    AdminCreditTokenUsageComponent,
    TPipe,
  ],
  templateUrl: './ai-credits-course-page.component.html',
  styleUrl: './ai-credits-course-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AiCreditsCoursePageComponent {
  protected readonly i18n = inject(I18nPort);
  private readonly regionalFormat = inject(RegionalFormatService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(AdminAiCreditsService);

  protected readonly help = AI_CONSUMPTION_HELP_TOPICS;
  protected readonly balanceKeys = ADMIN_CREDIT_BALANCE_KEYS;

  /** Course on display; empty until the admin picks one. */
  readonly courseCohortId = signal(this.route.snapshot.queryParamMap.get('course') ?? '');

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

  /** Whether the balance can be folded: only when every amount is exactly zero. */
  readonly foldAmounts = computed(() => {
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

  /** Physical cost of the period: the full one, or the known part marked incomplete. */
  readonly physicalCost = computed(() => {
    this.i18n.lang();
    const costs = this.summaryData()?.physical.totals.costs;
    if (!costs) {
      return null;
    }
    const unknown = this.i18n.t('admin.aiConsumption.credits.amount.unknown');
    return costs.costUsd !== null
      ? { value: creditUsdText(costs.costUsd, this.i18n.locale(), unknown), complete: true }
      : { value: creditUsdText(costs.knownCostUsd, this.i18n.locale(), unknown), complete: false };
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
    // The URL keeps the course, so a reload or a shared link opens the same one.
    effect(() => {
      const course = this.courseCohortId() || null;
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
  }

  /**
   * Picks a course.
   *
   * @param courseCohortId course picked; empty for none.
   */
  selectCourse(courseCohortId: string): void {
    this.courseCohortId.set(courseCohortId);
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
   * The policy as label-value pairs: the conversion with the locale's grouping, the formula, the
   * precision and what each kind of amount is rounded towards, in words.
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
      { label: t('roundingOf.available'), value: t('roundingMode.' + policy.rounding.available) },
      { label: t('roundingOf.amounts'), value: t('roundingMode.' + policy.rounding.amounts) },
      { label: t('roundingOf.debt'), value: t('roundingMode.' + policy.rounding.debt) },
    ];
  }

  private featureRow(group: CourseCreditGroup): FeatureRow {
    const locale = this.i18n.locale();
    const unknown = this.i18n.t('admin.aiConsumption.credits.amount.unknown');
    const numbers = { format: (n: number): string => this.regionalFormat.number(n) };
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
      cost:
        costs.costUsd === null
          ? this.i18n.t('admin.aiConsumption.credits.course.partialValue', {
              value: creditUsdText(costs.knownCostUsd, locale, unknown),
            })
          : creditUsdText(costs.costUsd, locale, unknown),
    };
  }
}
