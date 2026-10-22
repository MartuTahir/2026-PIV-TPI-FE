import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

import { GenericSearchField, GenericTitle, GenericViewToggle, ViewMode } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import { todayIsoDate, weekAgoIsoDate } from '../../../../utils/date-range.util';

import {
  AiDomain,
  ConsumptionFilters,
  DomainConsumption,
  isAiDomain,
  normalizeConsumptionFilters,
  withAllDomains,
} from '../../data-access/ai-consumption.models';
import { AiConsumptionService } from '../../data-access/ai-consumption.service';
import { domainLabelKey } from '../../data-access/ai-domain-labels';
import { toConsumptionProblem } from '../../data-access/consumption-error';
import { AI_CONSUMPTION_HELP_TOPICS } from '../../help-topics';
import { ConsumptionStateComponent } from '../../ui/consumption-state/consumption-state.component';
import { DomainCostShareChartComponent } from '../../ui/domain-cost-share-chart/domain-cost-share-chart.component';
import { DomainDetailDrawerComponent } from '../../ui/domain-detail-drawer/domain-detail-drawer.component';
import { DomainsRankingCardsComponent } from '../../ui/domains-ranking-cards/domains-ranking-cards.component';
import { DomainsRankingTableComponent } from '../../ui/domains-ranking-table/domains-ranking-table.component';

/**
 * Container page for the AI consumption ranking by functional domain.
 * Manages query parameters, 1-week default date filters with validations,
 * unified toolbar with search, date filters and view toggle,
 * contextual help-hint ("i") for estimated amounts,
 * domain ranking table/cards displayed above the cost distribution chart,
 * and opening domain details in an accessible drawer.
 */
@Component({
  selector: 'app-domains-ranking-page',
  standalone: true,
  imports: [
    GenericSearchField,
    GenericTitle,
    GenericViewToggle,
    HelpHintComponent,
    TPipe,
    ConsumptionStateComponent,
    DomainCostShareChartComponent,
    DomainDetailDrawerComponent,
    DomainsRankingCardsComponent,
    DomainsRankingTableComponent,
  ],
  template: `
    <section class="domains-ranking-page" aria-labelledby="domains-page-title">
      <header class="page-header">
        <div>
          <div class="title-row">
            <generic-title id="domains-page-title" [level]="1">
              {{ 'admin.aiConsumption.domainsRanking.title' | t }}
            </generic-title>
            <app-help-hint [topic]="help.estimatedAmounts" />
          </div>
          <p class="page-subtitle">
            {{ 'admin.aiConsumption.domainsRanking.subtitle' | t }}
          </p>
        </div>
      </header>

      <div
        class="toolbar-row"
        role="search"
        [attr.aria-label]="'admin.aiConsumption.domainsRanking.filtersAria' | t"
      >
        <div class="date-filters">
          <div class="filter-field">
            <label for="filter-from" class="filter-label">
              {{ 'admin.aiConsumption.domainsRanking.filterFrom' | t }}
            </label>
            <input
              id="filter-from"
              type="date"
              class="filter-input"
              [value]="from()"
              [max]="to()"
              (change)="onFromChange($event)"
            />
          </div>

          <div class="filter-field">
            <label for="filter-to" class="filter-label">
              {{ 'admin.aiConsumption.domainsRanking.filterTo' | t }}
            </label>
            <input
              id="filter-to"
              type="date"
              class="filter-input"
              [value]="to()"
              [min]="from()"
              [max]="today"
              (change)="onToChange($event)"
            />
          </div>
        </div>

        <div class="search-field">
          <generic-search-field
            class="domain-search"
            [label]="'admin.aiConsumption.domainsRanking.searchPlaceholder' | t"
            [placeholder]="'admin.aiConsumption.domainsRanking.searchPlaceholder' | t"
            [(value)]="searchTerm"
          />
        </div>

        <div class="view-toggle">
          <generic-view-toggle
            [mode]="viewMode()"
            (modeChange)="onViewModeChange($event)"
            [groupLabel]="'admin.aiConsumption.domainsRanking.viewMode' | t"
            [cardsLabel]="'admin.aiConsumption.domainsRanking.viewCards' | t"
            [listLabel]="'admin.aiConsumption.domainsRanking.viewList' | t"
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
        @if (viewMode() === 'list') {
          <app-domains-ranking-table
            [items]="filteredItems()"
            [filters]="filters()"
            [viewMode]="viewMode()"
            (detailRequested)="openDetail($event)"
          />
        } @else {
          <app-domains-ranking-cards
            [items]="filteredItems()"
            [filters]="filters()"
            [viewMode]="viewMode()"
            (detailRequested)="openDetail($event)"
          />
        }

        <div class="chart-section">
          <app-domain-cost-share-chart [items]="filteredItems()" />
        </div>

        <app-domain-detail-drawer
          [open]="isDrawerOpen()"
          [domain]="selectedDomain()"
          [detail]="detailData()"
          [loading]="detailQuery.isLoading()"
          [problem]="detailProblem()"
          (closed)="closeDrawer()"
          (retry)="detailQuery.reload()"
        />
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
  private readonly i18n = inject(I18nPort);

  protected readonly help = AI_CONSUMPTION_HELP_TOPICS;

  private readonly queryParamMap = toSignal(this.route.queryParamMap, { requireSync: true });

  readonly today = todayIsoDate();
  readonly defaultFrom = weekAgoIsoDate();

  readonly from = computed(() => this.queryParamMap().get('from') ?? this.defaultFrom);
  readonly to = computed(() => this.queryParamMap().get('to') ?? this.today);
  readonly searchTerm = signal<string>(this.queryParamMap().get('q') ?? '');
  readonly viewMode = computed<ViewMode>(() => {
    const v = this.queryParamMap().get('view');
    return v === 'cards' ? 'cards' : 'list';
  });

  readonly filters = computed<ConsumptionFilters>(() => {
    return normalizeConsumptionFilters({
      from: this.from(),
      to: this.to(),
      includeNonAi: false,
    });
  });

  readonly query = this.service.domainsResource(this.filters);

  /** Domains with calls, as the service sent them; drives the empty state. */
  readonly usedItems = computed(() =>
    this.query.hasValue() ? (this.query.value()?.items ?? []) : [],
  );

  /** Every domain of the closed list: the ones without usage come in zero, after the rest. */
  readonly items = computed(() => withAllDomains(this.usedItems()));

  readonly filteredItems = computed<readonly DomainConsumption[]>(() => {
    const term = this.searchTerm().trim().toLowerCase();
    const all = this.items();
    if (!term) {
      return all;
    }
    return all.filter(item => {
      const label = this.i18n.t(domainLabelKey(item.domain)).toLowerCase();
      return label.includes(term) || item.domain.toLowerCase().includes(term);
    });
  });

  readonly problem = computed(() => {
    const error = this.query.error();
    return error ? toConsumptionProblem(error) : null;
  });

  /** Drawer state for domain detail */
  readonly selectedDomain = signal<AiDomain | null>(null);
  readonly isDrawerOpen = signal<boolean>(false);

  private readonly targetDomainSignal = computed(() => this.selectedDomain() ?? undefined);
  readonly detailQuery = this.service.domainDetailResource(this.targetDomainSignal, this.filters);

  readonly detailData = computed(() =>
    this.detailQuery.hasValue() ? this.detailQuery.value() : null,
  );

  readonly detailProblem = computed(() => {
    const error = this.detailQuery.error();
    return error ? toConsumptionProblem(error) : null;
  });

  openDetail(domain: string): void {
    if (isAiDomain(domain)) {
      this.selectedDomain.set(domain);
      this.isDrawerOpen.set(true);
    }
  }

  closeDrawer(): void {
    this.isDrawerOpen.set(false);
    this.selectedDomain.set(null);
  }

  onSearchChange(term: string): void {
    this.searchTerm.set(term);
  }

  onViewModeChange(mode: ViewMode): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { view: mode === 'cards' ? 'cards' : null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  onFromChange(eventOrVal: Event | string): void {
    let val =
      typeof eventOrVal === 'string' ? eventOrVal : (eventOrVal.target as HTMLInputElement).value;
    if (!val) {
      return;
    }
    if (val > this.today) {
      val = this.today;
    }
    const currentTo = this.to();
    let newTo = currentTo;
    if (val > currentTo) {
      newTo = val;
    }
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        from: val,
        to: newTo,
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  onToChange(eventOrVal: Event | string): void {
    let val =
      typeof eventOrVal === 'string' ? eventOrVal : (eventOrVal.target as HTMLInputElement).value;
    if (!val) {
      return;
    }
    if (val > this.today) {
      val = this.today;
    }
    const currentFrom = this.from();
    let newFrom = currentFrom;
    if (val < currentFrom) {
      newFrom = val;
    }
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        from: newFrom,
        to: val,
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
