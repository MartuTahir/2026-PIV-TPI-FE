import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';

import { GenericSelect, GenericSelectOption, GenericTitle } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';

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
import { EstimatedAmountsNoteComponent } from '../../ui/estimated-amounts-note/estimated-amounts-note.component';
import { FundsBalanceComponent } from '../../ui/funds-balance/funds-balance.component';
import { DomainCostShareChartComponent } from '../../ui/domain-cost-share-chart/domain-cost-share-chart.component';
import { MonthMetricsComponent } from '../../ui/month-metrics/month-metrics.component';

/**
 * Summary of the month of the "Consumo de IA" tab (Backoffice AI group, `GET
 * /api/llm/admin/consumption/summary`): what the AI cost, how much of the monthly ceiling it used
 * and the balance of the providers. It is the entry screen of the tab.
 *
 * - The admin picks the month (the current one and the eleven before it); it lives in a signal and
 *   the query follows it. Courses without AI are always left out, as in the cost over time.
 * - The month goes to the service as the dates of its first and last day in UTC, except the current
 *   month, which needs none: the service measures it up to today by its own clock.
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
    ConsumptionStateComponent,
    DomainCostShareChartComponent,
    EstimatedAmountsNoteComponent,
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
        <!-- The help sits beside the heading, never inside it, so the page keeps its own name. -->
        <div class="title-row">
          <generic-title [level]="1">{{ 'admin.aiConsumption.summary.title' | t }}</generic-title>
          <app-help-hint [topic]="help.monthSummary" />
        </div>
        <p class="description">{{ 'admin.aiConsumption.summary.description' | t }}</p>
      </header>

      <fieldset class="filters">
        <legend class="tpi-sr-only">
          {{ 'admin.aiConsumption.summary.filters.label' | t }}
        </legend>
        <generic-select
          [label]="'admin.aiConsumption.summary.filters.month' | t"
          [options]="monthOptions()"
          [(value)]="selectedMonth"
        />
      </fieldset>

      <app-estimated-amounts-note />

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
            <app-month-metrics [month]="current.month" />
            <app-ceiling-usage
              [usedPct]="current.month.ceilingUsedPct"
              [costUsd]="current.month.costUsd"
              [ceilingUsd]="current.month.ceilingUsd"
            />
            <app-funds-balance [balance]="current.balance" />
            @if (domainItems(); as items) {
              <app-domain-cost-share-chart [items]="items" />
            }
          </div>
        }
      </app-consumption-state>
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

  /** Cost per domain of the same month, for the share chart; a failure only leaves the chart out. */
  protected readonly domains = this.service.domainsResource(() => this.filters());
  protected readonly domainItems = computed(() => {
    const items = this.domains.hasValue() ? this.domains.value()?.items : undefined;
    return items?.length ? items : undefined;
  });

  /** Retry of the summary also asks again for the chart, which a failure leaves out. */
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
}
