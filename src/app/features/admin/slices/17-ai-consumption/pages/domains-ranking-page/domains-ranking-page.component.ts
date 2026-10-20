import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

import { GenericSearchField, GenericViewToggle, ViewMode } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import { todayIsoDate, weekAgoIsoDate } from '../../../../utils/date-range.util';

import {
  AiDomain,
  ConsumptionFilters,
  DomainConsumption,
  isAiDomain,
  normalizeConsumptionFilters,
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
            <h2 id="domains-page-title" class="page-title">
              {{ 'admin.aiConsumption.domainsRanking.title' | t }}
            </h2>
            <app-help-hint [topic]="help.estimated" />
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
            [value]="searchTerm()"
            (valueChange)="onSearchChange($event)"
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
        [empty]="items().length === 0"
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

        <app-domain-cost-share-chart [items]="filteredItems()" />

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
  styles: `
    :host {
      display: block;
    }
    .domains-ranking-page {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
    }
    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 1rem;
      flex-wrap: wrap;
    }
    .title-row {
      display: flex;
      align-items: center;
      gap: var(--space-1, 0.5rem);
    }
    .page-title {
      font-size: 1.5rem;
      font-weight: 700;
      margin: 0;
      color: var(--tpi-text, #f8fafc);
    }
    .page-subtitle {
      font-size: 0.875rem;
      color: var(--tpi-text-secondary, #94a3b8);
      margin: 0.25rem 0 0 0;
    }
    .toolbar-row {
      display: flex;
      align-items: flex-end;
      gap: 1rem;
      flex-wrap: wrap;
      padding: 1rem;
      background: var(--tpi-surface, #1e1f21);
      border: 1px solid var(--tpi-border, #282f3d);
      border-radius: var(--radius-control, 6px);
    }
    .date-filters {
      display: flex;
      align-items: flex-end;
      gap: 1rem;
      flex-wrap: wrap;
    }
    .filter-field {
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
    }
    .filter-label {
      font-size: 0.75rem;
      font-weight: 600;
      color: var(--tpi-text-secondary, #94a3b8);
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .filter-input {
      background: var(--tpi-surface-alt, #18191b);
      border: 1px solid var(--tpi-border, #282f3d);
      border-radius: var(--radius-control, 4px);
      color: var(--tpi-text, #f8fafc);
      padding: 0.45rem 0.65rem;
      font-size: 0.875rem;
      font-family: inherit;
      height: 2.375rem;
      box-sizing: border-box;
    }
    .filter-input:focus-visible {
      outline: 2px solid var(--tpi-primary, #60a5fa);
      outline-offset: 1px;
    }
    .search-field {
      flex: 1 1 14rem;
      min-width: 12rem;
      max-width: 24rem;
    }
    .view-toggle {
      display: flex;
      align-items: flex-end;
      margin-inline-start: auto;
    }
  `,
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

  readonly items = computed(() => (this.query.hasValue() ? (this.query.value()?.items ?? []) : []));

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
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { q: term.trim() ? term.trim() : null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  onViewModeChange(mode: ViewMode): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { view: mode === 'cards' ? 'cards' : null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  onFromChange(event: Event): void {
    let val = (event.target as HTMLInputElement).value;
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

  onToChange(event: Event): void {
    let val = (event.target as HTMLInputElement).value;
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
