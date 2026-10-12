import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

import { GenericViewToggle, ViewMode } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../../../core/i18n';

import { ConsumptionFilters } from '../../data-access/ai-consumption.models';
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
          <h2 id="domains-page-title" class="page-title">
            {{ 'admin.aiConsumption.domainsRanking.title' | t }}
          </h2>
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
        <div class="filter-field">
          <label for="filter-from" class="filter-label">
            {{ 'admin.aiConsumption.domainsRanking.filterFrom' | t }}
          </label>
          <input
            id="filter-from"
            type="date"
            class="filter-input"
            [value]="from() ?? ''"
            [max]="to() ?? ''"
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
            [value]="to() ?? ''"
            [min]="from() ?? ''"
            (change)="onToChange($event)"
          />
        </div>

        <div class="filter-checkbox-field">
          <label class="checkbox-label">
            <input
              type="checkbox"
              class="checkbox-control"
              [checked]="includeNonAi()"
              (change)="onIncludeNonAiChange($event)"
            />
            <span>{{ 'admin.aiConsumption.domainsRanking.includeNonAi' | t }}</span>
          </label>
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
    .page-title {
      font-size: 1.5rem;
      font-weight: 700;
      margin: 0 0 0.25rem 0;
      color: var(--tpi-text, #f8fafc);
    }
    .page-subtitle {
      font-size: 0.875rem;
      color: var(--tpi-text-secondary, #94a3b8);
      margin: 0;
    }
    .header-actions {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }
    .filters-bar {
      display: flex;
      align-items: flex-end;
      gap: 1rem;
      flex-wrap: wrap;
      padding: 1rem;
      background: var(--tpi-surface, #1e1f21);
      border: 1px solid var(--tpi-border, #282f3d);
      border-radius: 6px;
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
      border-radius: 4px;
      color: var(--tpi-text, #f8fafc);
      padding: 0.45rem 0.65rem;
      font-size: 0.875rem;
      font-family: inherit;
    }
    .filter-input:focus-visible {
      outline: 2px solid var(--tpi-primary, #60a5fa);
      outline-offset: 1px;
    }
    .filter-checkbox-field {
      display: flex;
      align-items: center;
      padding-bottom: 0.45rem;
    }
    .checkbox-label {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      font-size: 0.875rem;
      color: var(--tpi-text, #f8fafc);
      cursor: pointer;
      user-select: none;
    }
    .checkbox-control {
      cursor: pointer;
      accent-color: var(--tpi-primary, #60a5fa);
      width: 1rem;
      height: 1rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DomainsRankingPageComponent {
  private readonly service = inject(AiConsumptionService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  private readonly queryParamMap = this.route.queryParamMap
    ? toSignal(this.route.queryParamMap)
    : undefined;

  readonly from = computed(() => {
    return (
      this.queryParamMap?.()?.get('from') ??
      this.route.snapshot?.queryParamMap?.get('from') ??
      undefined
    );
  });

  readonly to = computed(() => {
    return (
      this.queryParamMap?.()?.get('to') ??
      this.route.snapshot?.queryParamMap?.get('to') ??
      undefined
    );
  });

  readonly includeNonAi = computed(() => {
    const val =
      this.queryParamMap?.()?.get('include_non_ai') ??
      this.route.snapshot?.queryParamMap?.get('include_non_ai');
    return val === 'true';
  });

  readonly viewMode = computed<ViewMode>(() => {
    const v =
      this.queryParamMap?.()?.get('view') ?? this.route.snapshot?.queryParamMap?.get('view');
    return v === 'cards' ? 'cards' : 'list';
  });

  readonly filters = computed<ConsumptionFilters>(() => ({
    from: this.from(),
    to: this.to(),
    includeNonAi: this.includeNonAi(),
  }));

  readonly query = this.service.domainsResource(this.filters);

  readonly items = computed(() => this.query.value()?.items ?? []);

  readonly problem = computed(() => {
    const error = this.query.error();
    return error ? toConsumptionProblem(error) : null;
  });

  protected onViewModeChange(mode: ViewMode): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { view: mode === 'cards' ? 'cards' : null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected onFromChange(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { from: val ? val : null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected onToChange(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { to: val ? val : null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected onIncludeNonAiChange(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { include_non_ai: checked ? 'true' : null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
