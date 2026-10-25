import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { GenericSelect, GenericSelectOption, GenericTitle } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { ToastService } from '../../../../../../core/services/toast.service';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';

import { CeilingRequest } from '../../data-access/ai-consumption.models';
import { AiConsumptionService } from '../../data-access/ai-consumption.service';
import { toConsumptionProblem } from '../../data-access/consumption-error';
import {
  MonthKey,
  filtersForMonth,
  formatMonth,
  monthKeyOf,
  monthKeysOffered,
} from '../../data-access/summary-month';
import { AI_CONSUMPTION_HELP_TOPICS } from '../../help-topics';
import { CeilingUsageComponent } from '../../ui/ceiling-usage/ceiling-usage.component';
import { ConsumptionStateComponent } from '../../ui/consumption-state/consumption-state.component';
import { FundsBalanceComponent } from '../../ui/funds-balance/funds-balance.component';
import { DomainCostRankingComponent } from '../../ui/domain-cost-ranking/domain-cost-ranking.component';
import { MonthMetricsComponent } from '../../ui/month-metrics/month-metrics.component';
import { SetCeilingDrawerComponent } from '../../ui/set-ceiling-drawer/set-ceiling-drawer.component';

/**
 * Summary of the month of the "Consumo de IA" tab (Backoffice AI group, `GET
 * /api/llm/admin/consumption/summary`): what the AI cost, how much of the monthly ceiling it used
 * and the balance of the providers. It is the entry screen of the tab.
 *
 * - The admin picks the month (the current one and the eleven before it); it lives in a signal and
 *   the query follows it. Courses without AI are always left out, as in the cost over time.
 * - The month goes to the service as the dates of its first and last day in UTC, except the current
 *   month, which needs none: the service measures it up to today by its own clock.
 * - The cost against the ceiling opens the data as a strip; under it the ranking of the cost by
 *   function is the focus and the calls, tokens and provider balance sit beside it.
 * - The data lives under `app-consumption-state`, which owns loading, failure with retry and the
 *   empty month (no calls).
 * - The screen opens with its own title, the only `h1` of the page: neither the shell nor the tab
 *   brings one, and each block below is an `h2`. The filters sit in a `fieldset` with a legend.
 */
@Component({
  selector: 'app-ai-consumption-summary',
  standalone: true,
  imports: [
    CeilingUsageComponent,
    SetCeilingDrawerComponent,
    ConsumptionStateComponent,
    DomainCostRankingComponent,
    FundsBalanceComponent,
    GenericSelect,
    GenericTitle,
    HelpHintComponent,
    MonthMetricsComponent,
    TPipe,
  ],
  template: `
    <section class="summary" [attr.aria-busy]="summary.isLoading()">
      <header>
        <div class="head-row">
          <!-- The help sits beside the heading, never inside it, so the page keeps its own name. -->
          <div class="title-row">
            <generic-title [level]="1">{{ 'admin.aiConsumption.summary.title' | t }}</generic-title>
            <app-help-hint [topic]="help.monthSummary" />
          </div>
          <fieldset class="filters">
            <legend class="tpi-sr-only">
              {{ 'admin.aiConsumption.summary.filters.label' | t }}
            </legend>
            <span class="filter-label" aria-hidden="true">
              {{ 'admin.aiConsumption.summary.filters.month' | t }}
            </span>
            <generic-select
              [ariaLabel]="'admin.aiConsumption.summary.filters.month' | t"
              [options]="monthOptions()"
              [(value)]="selectedMonth"
            />
          </fieldset>
        </div>
      </header>

      <app-consumption-state
        [loading]="summary.isLoading()"
        [problem]="problem()"
        [empty]="isEmpty()"
        emptyTitleKey="admin.aiConsumption.summary.empty.title"
        emptyDescriptionKey="admin.aiConsumption.summary.empty.description"
        (retry)="retry()"
      >
        @if (data(); as current) {
          <div class="blocks">
            <app-ceiling-usage
              [usedPct]="current.month.ceilingUsedPct"
              [costUsd]="current.month.costUsd"
              [ceilingUsd]="current.month.ceilingUsd"
              (editRequested)="openCeiling()"
            />
            <div class="body" [class.split]="domainItems()">
              @if (domainItems(); as items) {
                <app-domain-cost-ranking [items]="items" />
              }
              <div class="column">
                <app-month-metrics [month]="current.month" />
                <app-funds-balance [balance]="current.balance" />
              </div>
            </div>
          </div>
        }
      </app-consumption-state>

      <app-set-ceiling-drawer
        [open]="ceilingOpen()"
        [current]="data()?.month?.ceilingUsd ?? ''"
        [sending]="ceilingSending()"
        [submissionError]="ceilingError()"
        (closed)="ceilingOpen.set(false)"
        (submitted)="saveCeiling($event)"
      />
    </section>
  `,
  styleUrl: './ai-consumption-summary.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AiConsumptionSummaryComponent {
  private readonly service = inject(AiConsumptionService);
  private readonly i18n = inject(I18nPort);

  /** Help of the page heading; the blocks under it bring their own. */
  protected readonly help = AI_CONSUMPTION_HELP_TOPICS;

  /**
   * Instant the screen opened: it decides which month is the current one. It is read once, on
   * purpose: a screen left open across the turn of the month keeps offering the old months until it
   * is reloaded, a rare case that is not worth a timer.
   */
  private readonly now = new Date();

  /** Month on display; the current one when the screen opens. */
  protected readonly selectedMonth = signal<MonthKey>(monthKeyOf(this.now));

  /** Filters of the request, from the month; courses without AI are never counted. */
  private readonly filters = computed(() => filtersForMonth(this.selectedMonth(), false, this.now));

  protected readonly summary = this.service.summaryResource(() => this.filters());

  /** Cost per domain of the same month, for the ranking; a failure only leaves the ranking out. */
  protected readonly domains = this.service.domainsResource(() => this.filters());
  protected readonly domainItems = computed(() => {
    const items = this.domains.hasValue() ? this.domains.value()?.items : undefined;
    return items?.length ? items : undefined;
  });

  /** Retry of the summary also asks again for the ranking, which a failure leaves out. */
  protected retry(): void {
    this.summary.reload();
    this.domains.reload();
  }

  /** The months the admin can pick, in the language of the user. */
  protected readonly monthOptions = computed<GenericSelectOption[]>(() =>
    monthKeysOffered(this.now).map(month => ({
      value: month,
      label: formatMonth(month, this.i18n.locale()),
    })),
  );

  /** The failure of the last request, or null. `error()` is safe to read in any state. */
  protected readonly problem = computed(() => {
    const failure = this.summary.error();
    return failure ? toConsumptionProblem(failure) : null;
  });

  /** The summary, only once it is there: `value()` throws while the request is in error. */
  protected readonly data = computed(() =>
    this.summary.hasValue() ? this.summary.value() : undefined,
  );

  /** A month without calls has nothing to show but its own empty state. */
  protected readonly isEmpty = computed(() => this.data()?.month.calls === 0);

  private readonly toasts = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly ceilingOpen = signal(false);
  protected readonly ceilingSending = signal(false);
  protected readonly ceilingError = signal('');

  protected openCeiling(): void {
    this.ceilingError.set('');
    this.ceilingOpen.set(true);
  }

  /** Sends the new ceiling and asks the summary again, so the bar and the level follow it. */
  protected saveCeiling(body: CeilingRequest): void {
    this.ceilingSending.set(true);
    this.ceilingError.set('');
    this.service
      .setMonthlyCeiling(body)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.ceilingSending.set(false);
          this.ceilingOpen.set(false);
          this.summary.reload();
          this.toasts.success(this.i18n.t('admin.aiConsumption.summary.ceiling.edit.saved'));
        },
        error: (failure: unknown) => {
          this.ceilingSending.set(false);
          // The service refused the amount or the reason: say so, instead of a generic failure.
          const refused = toConsumptionProblem(failure).status === 422;
          this.ceilingError.set(
            this.i18n.t(
              `admin.aiConsumption.summary.ceiling.edit.${refused ? 'rejected' : 'saveFailed'}`,
            ),
          );
        },
      });
  }
}
