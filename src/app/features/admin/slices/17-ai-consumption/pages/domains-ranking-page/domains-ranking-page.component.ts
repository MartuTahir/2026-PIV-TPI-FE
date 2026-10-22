import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

import {
  GenericCheckbox,
  GenericInput,
  GenericTitle,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n';

import {
  ConsumptionFilters,
  normalizeConsumptionFilters,
  withAllDomains,
} from '../../data-access/ai-consumption.models';
import { AiConsumptionService } from '../../data-access/ai-consumption.service';
import { toConsumptionProblem } from '../../data-access/consumption-error';
import { ConsumptionStateComponent } from '../../ui/consumption-state/consumption-state.component';
import { DomainCostShareChartComponent } from '../../ui/domain-cost-share-chart/domain-cost-share-chart.component';
import { DomainsRankingCardsComponent } from '../../ui/domains-ranking-cards/domains-ranking-cards.component';
import { DomainsRankingTableComponent } from '../../ui/domains-ranking-table/domains-ranking-table.component';
import { EstimatedAmountsNoteComponent } from '../../ui/estimated-amounts-note/estimated-amounts-note.component';

/**
 * Container page for the AI consumption ranking by functional domain (Prompt 3).
 * Manages query parameters, reactive filters and delegates visual presentation
 * to presentational components (chart, table, cards, states).
 */
@Component({
  selector: 'app-domains-ranking-page',
  standalone: true,
  imports: [
    GenericCheckbox,
    GenericInput,
    GenericTitle,
    GenericViewToggle,
    TPipe,
    ConsumptionStateComponent,
    DomainCostShareChartComponent,
    DomainsRankingCardsComponent,
    DomainsRankingTableComponent,
    EstimatedAmountsNoteComponent,
  ],
  template: `
    <section class="domains-ranking-page" aria-labelledby="domains-page-title">
      <header class="page-header">
        <div>
          <generic-title id="domains-page-title" [level]="1">
            {{ 'admin.aiConsumption.domainsRanking.title' | t }}
          </generic-title>
          <p class="page-subtitle">
            {{ 'admin.aiConsumption.domainsRanking.subtitle' | t }}
          </p>
        </div>

        <div class="header-actions">
          <generic-view-toggle
            [mode]="viewMode()"
            (modeChange)="onViewModeChange($event)"
            [groupLabel]="'admin.aiConsumption.domainsRanking.viewMode' | t"
            [cardsLabel]="'admin.aiConsumption.domainsRanking.viewCards' | t"
            [listLabel]="'admin.aiConsumption.domainsRanking.viewList' | t"
          />
        </div>
      </header>

      <div
        class="filters-bar"
        role="search"
        [attr.aria-label]="'admin.aiConsumption.domainsRanking.filtersAria' | t"
      >
        <generic-input
          class="filter-from"
          type="date"
          [label]="'admin.aiConsumption.domainsRanking.filterFrom' | t"
          [value]="from() ?? ''"
          [max]="to() ?? ''"
          (valueChange)="onFromChange($event)"
        />

        <generic-input
          class="filter-to"
          type="date"
          [label]="'admin.aiConsumption.domainsRanking.filterTo' | t"
          [value]="to() ?? ''"
          [min]="from() ?? ''"
          (valueChange)="onToChange($event)"
        />

        <div class="filter-checkbox-field">
          <generic-checkbox
            [label]="'admin.aiConsumption.domainsRanking.includeNonAi' | t"
            [checked]="includeNonAi()"
            (checkedChange)="onIncludeNonAiChange($event)"
          />
        </div>
      </div>

      <app-consumption-state
        [loading]="query.isLoading()"
        [problem]="problem()"
        [empty]="usedItems().length === 0"
        [emptyTitleKey]="'admin.aiConsumption.domainsRanking.emptyTitle'"
        [emptyDescriptionKey]="'admin.aiConsumption.domainsRanking.emptyDescription'"
        (retry)="query.reload()"
      >
        <app-estimated-amounts-note />

        <app-domain-cost-share-chart [items]="items()" />

        @if (viewMode() === 'list') {
          <app-domains-ranking-table
            [items]="items()"
            [filters]="filters()"
            [viewMode]="viewMode()"
          />
        } @else {
          <app-domains-ranking-cards
            [items]="items()"
            [filters]="filters()"
            [viewMode]="viewMode()"
          />
        }
      </app-consumption-state>
    </section>
  `,
  styleUrl: './domains-ranking-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DomainsRankingPageComponent {
  private readonly service = inject(AiConsumptionService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  private readonly queryParamMap = toSignal(this.route.queryParamMap, { requireSync: true });

  readonly from = computed(() => this.queryParamMap().get('from') ?? undefined);
  readonly to = computed(() => this.queryParamMap().get('to') ?? undefined);
  readonly includeNonAi = computed(() => this.queryParamMap().get('include_non_ai') === 'true');
  readonly viewMode = computed<ViewMode>(() => {
    const v = this.queryParamMap().get('view');
    return v === 'cards' ? 'cards' : 'list';
  });

  readonly filters = computed<ConsumptionFilters>(() => {
    return normalizeConsumptionFilters({
      from: this.from(),
      to: this.to(),
      includeNonAi: this.includeNonAi(),
    });
  });

  readonly query = this.service.domainsResource(this.filters);

  /** Domains with calls, as the service sent them; drives the empty state. */
  readonly usedItems = computed(() =>
    this.query.hasValue() ? (this.query.value()?.items ?? []) : [],
  );

  /** Every domain of the closed list: the ones without usage come in zero, after the rest. */
  readonly items = computed(() => withAllDomains(this.usedItems()));

  readonly problem = computed(() => {
    const error = this.query.error();
    return error ? toConsumptionProblem(error) : null;
  });

  onViewModeChange(mode: ViewMode): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { view: mode === 'cards' ? 'cards' : null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  onFromChange(val: string): void {
    const currentTo = this.to();
    const newTo = val && currentTo && val > currentTo ? val : currentTo;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        from: val ? val : null,
        ...(newTo !== currentTo ? { to: newTo } : {}),
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  onToChange(val: string): void {
    const currentFrom = this.from();
    const newTo = val && currentFrom && currentFrom > val ? currentFrom : val;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { to: newTo ? newTo : null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  onIncludeNonAiChange(checked: boolean): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { include_non_ai: checked ? 'true' : null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
