import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

import {
  GenericInput,
  GenericSearchField,
  GenericTitle,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../../../core/i18n';
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import { todayIsoDate, weekAgoIsoDate } from '../../../../utils/date-range.util';

import {
  ConsumptionFilters,
  DomainConsumption,
  isAiDomain,
  normalizeConsumptionFilters,
  withAllDomains,
} from '../../data-access/ai-consumption.models';
import { AiConsumptionService } from '../../data-access/ai-consumption.service';
import { domainLabel } from '../../data-access/ai-domain-labels';
import { toConsumptionProblem } from '../../data-access/consumption-error';
import { AI_CONSUMPTION_HELP_TOPICS } from '../../help-topics';
import { ConsumptionStateComponent } from '../../ui/consumption-state/consumption-state.component';
import { DomainsRankingCardsComponent } from '../../ui/domains-ranking-cards/domains-ranking-cards.component';
import { DomainsRankingTableComponent } from '../../ui/domains-ranking-table/domains-ranking-table.component';

/**
 * Container page for the AI consumption ranking by functional domain.
 * Manages query parameters, 1-week default date filters with validations,
 * unified toolbar with search, date filters and view toggle,
 * contextual help-hint ("i") for estimated amounts,
 * and the domain ranking table/cards, whose detail opens its own page (`domains/:domain`).
 */
@Component({
  selector: 'app-domains-ranking-page',
  standalone: true,
  imports: [
    GenericInput,
    GenericSearchField,
    GenericTitle,
    GenericViewToggle,
    HelpHintComponent,
    TPipe,
    ConsumptionStateComponent,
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
            <app-help-hint [topic]="help.domainUsage" />
          </div>
        </div>
      </header>

      <div
        class="toolbar-row"
        role="search"
        [attr.aria-label]="'admin.aiConsumption.domainsRanking.filtersAria' | t"
      >
        <generic-input
          class="filter-from"
          type="date"
          [label]="'admin.aiConsumption.domainsRanking.filterFrom' | t"
          [value]="dateFrom() ?? ''"
          [max]="dateTo() ?? ''"
          (valueChange)="onFromChange($event)"
        />

        <generic-input
          class="filter-to"
          type="date"
          [label]="'admin.aiConsumption.domainsRanking.filterTo' | t"
          [value]="dateTo() ?? ''"
          [min]="dateFrom() ?? ''"
          [max]="today"
          (valueChange)="onToChange($event)"
        />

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

  readonly dateFrom = computed(() => this.queryParamMap().get('from') ?? this.defaultFrom);
  readonly dateTo = computed(() => this.queryParamMap().get('to') ?? this.today);
  readonly searchTerm = signal<string>(this.queryParamMap().get('q') ?? '');
  readonly viewMode = computed<ViewMode>(() => {
    const v = this.queryParamMap().get('view');
    return v === 'cards' ? 'cards' : 'list';
  });

  readonly filters = computed<ConsumptionFilters>(() => {
    return normalizeConsumptionFilters({
      from: this.dateFrom(),
      to: this.dateTo(),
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
    this.i18n.lang();
    const term = this.searchTerm().trim().toLowerCase();
    const all = this.items();
    if (!term) {
      return all;
    }
    return all.filter(item => {
      const label = domainLabel(item.domain, this.i18n).toLowerCase();
      return label.includes(term) || item.domain.toLowerCase().includes(term);
    });
  });

  readonly problem = computed(() => {
    const error = this.query.error();
    return error ? toConsumptionProblem(error) : null;
  });

  /**
   * The detail is its own page, so the browser Back button and the page's back link both work. The
   * query (period, filters, view, search) goes along so the way back restores the ranking as it was.
   */
  openDetail(domain: string): void {
    if (isAiDomain(domain)) {
      // The search box does not write to the URL, so the current term is merged in here.
      void this.router.navigate(['/admin/ai-consumption/domains', domain], {
        queryParams: { q: this.searchTerm().trim() || null },
        queryParamsHandling: 'merge',
      });
    }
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

  onFromChange(value: string): void {
    let val = value;
    if (!val) {
      return;
    }
    if (val > this.today) {
      val = this.today;
    }
    const currentTo = this.dateTo();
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

  onToChange(value: string): void {
    let val = value;
    if (!val) {
      return;
    }
    if (val > this.today) {
      val = this.today;
    }
    const currentFrom = this.dateFrom();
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
