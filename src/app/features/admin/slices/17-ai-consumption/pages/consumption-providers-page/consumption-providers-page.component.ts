import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCard,
  GenericInput,
  GenericPagination,
  GenericSelect,
  GenericSelectOption,
  GenericTable,
  GenericTableCell,
  GenericTableColumn,
  GenericTableRow,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../../../core/i18n/i18n.port';
import { TPipe } from '../../../../../../core/i18n/t.pipe';
import { formatPercent, formatUsd, percentOf } from '../../data-access/decimal-usd';
import { ConsumptionProblem, toConsumptionProblem } from '../../data-access/consumption-error';
import { ProviderConsumption } from '../../data-access/ai-consumption.models';
import { AiConsumptionService } from '../../data-access/ai-consumption.service';
import { ConsumptionStateComponent } from '../../ui/consumption-state/consumption-state.component';
import { EstimatedAmountsNoteComponent } from '../../ui/estimated-amounts-note/estimated-amounts-note.component';
import { ProviderFundsDrawerComponent } from '../../ui/provider-funds-drawer/provider-funds-drawer.component';

/** A provider as the table and the cards show it: every amount already formatted once. */
export interface ProviderView {
  providerKey: string;
  displayName: string;
  funded: string;
  consumed: string;
  remaining: string;
  consumedPct: string;
  liveStatus: ProviderConsumption['liveStatus'];
  /** Date and time of the last funds update, or null when it was never set. */
  lastUpdate: string | null;
}

/**
 * Administration screen: Balance per provider.
 * Route: /admin/ai-consumption/providers
 *
 * Displays AI providers with their current funded balance, consumed cost, remaining funds,
 * and live credit state. Allows administrators to update funded balance via a side drawer
 * with idempotent mutations. The view (`view=cards`), search, status, and sort filters live
 * in the URL.
 */
@Component({
  selector: 'app-consumption-providers-page',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCard,
    GenericInput,
    GenericPagination,
    GenericSelect,
    GenericTable,
    GenericTableCell,
    GenericViewToggle,
    TPipe,
    ConsumptionStateComponent,
    EstimatedAmountsNoteComponent,
    ProviderFundsDrawerComponent,
  ],
  template: `
    <section class="providers-page" aria-labelledby="providers-page-title">
      <header class="page-header">
        <div class="header-intro">
          <h1 id="providers-page-title" class="page-title">
            {{ 'admin.aiConsumption.providers.title' | t }}
          </h1>
          <p class="page-subtitle">
            {{ 'admin.aiConsumption.providers.subtitle' | t }}
          </p>
        </div>

        <div class="header-actions">
          <generic-view-toggle
            [mode]="viewMode()"
            (modeChange)="onViewModeChange($event)"
            [groupLabel]="'admin.aiConsumption.providers.viewMode' | t"
            [cardsLabel]="'admin.aiConsumption.providers.viewCards' | t"
            [listLabel]="'admin.aiConsumption.providers.viewList' | t"
          />
        </div>
      </header>

      <div
        class="filters-bar"
        role="search"
        [attr.aria-label]="'admin.aiConsumption.providers.filtersAria' | t"
      >
        <div class="filter-search">
          <generic-input
            type="search"
            [placeholder]="'admin.aiConsumption.providers.filters.searchPlaceholder' | t"
            [ariaLabel]="'admin.aiConsumption.providers.filters.search' | t"
            [value]="searchTerm()"
            (valueChange)="onSearchChange($event)"
          />
        </div>

        <div class="filter-controls">
          <div class="filter-item">
            <generic-select
              variant="native"
              [ariaLabel]="'admin.aiConsumption.providers.filters.status' | t"
              [options]="statusOptions()"
              [value]="statusFilter()"
              (valueChange)="onStatusFilterChange($event)"
            />
          </div>

          <div class="filter-item">
            <generic-select
              variant="native"
              [ariaLabel]="'admin.aiConsumption.providers.filters.sort' | t"
              [options]="sortOptions()"
              [value]="sortBy()"
              (valueChange)="onSortChange($event)"
            />
          </div>
        </div>
      </div>

      <app-consumption-state
        [loading]="query.isLoading()"
        [problem]="problem()"
        [empty]="rawItems().length === 0"
        [emptyTitleKey]="'admin.aiConsumption.providers.emptyTitle'"
        [emptyDescriptionKey]="'admin.aiConsumption.providers.emptyDescription'"
        (retry)="query.reload()"
      >
        <app-estimated-amounts-note />

        @if (rawItems().length > 0 && filteredItems().length === 0) {
          <div class="no-results" role="status">
            <p>{{ 'admin.aiConsumption.providers.noFilteredResults' | t }}</p>
          </div>
        } @else if (viewMode() === 'list') {
          <div class="table-container">
            <generic-table
              [columns]="columns()"
              [rows]="rows()"
              [searchable]="false"
              [pageSize]="100"
              [caption]="'admin.aiConsumption.providers.tableCaption' | t"
            >
              <ng-template genericTableCell="provider" let-row>
                <div class="provider-cell">
                  <span class="provider-name">{{ row['displayName'] }}</span>
                  @if (row['displayName'] !== row['providerKey']) {
                    <span class="provider-key">{{ row['providerKey'] }}</span>
                  }
                </div>
              </ng-template>

              <ng-template genericTableCell="funded" let-row>
                <span class="amount-cell">{{ row['funded'] }}</span>
              </ng-template>

              <ng-template genericTableCell="consumed" let-row>
                <span class="amount-cell">{{ row['consumed'] }}</span>
              </ng-template>

              <ng-template genericTableCell="remaining" let-row>
                <span class="amount-cell remaining">{{ row['remaining'] }}</span>
              </ng-template>

              <ng-template genericTableCell="consumedPct" let-row>
                <span class="amount-cell">{{ row['consumedPct'] }}</span>
              </ng-template>

              <ng-template genericTableCell="status" let-row>
                @if (row['liveStatus'] === 'LIVE') {
                  <generic-badge tone="success" size="sm">
                    {{ 'admin.aiConsumption.providers.status.live' | t }}
                  </generic-badge>
                } @else {
                  <generic-badge tone="neutral" size="sm">
                    {{ 'admin.aiConsumption.providers.status.declaredOnly' | t }}
                  </generic-badge>
                }
              </ng-template>

              <ng-template genericTableCell="lastUpdate" let-row>
                @if (row['lastUpdate']; as update) {
                  <span class="update-date">{{ update }}</span>
                } @else {
                  <span class="muted">—</span>
                }
              </ng-template>

              <ng-template genericTableCell="actions" let-row>
                <div class="actions-cell">
                  <generic-button
                    variant="secondary"
                    size="sm"
                    [attr.aria-label]="
                      'admin.aiConsumption.providers.actions.setFundsAria'
                        | t: { provider: row['displayName'] }
                    "
                    (click)="openFundsDrawerByKey(row.id)"
                  >
                    {{ 'admin.aiConsumption.providers.actions.setFunds' | t }}
                  </generic-button>
                </div>
              </ng-template>
            </generic-table>
          </div>
        } @else {
          <div class="cards-grid" role="list">
            @for (item of cards(); track item.providerKey) {
              <generic-card role="listitem" class="provider-card" padding="none">
                <article class="card-content">
                  <header class="card-header">
                    <div class="card-identity">
                      <h3 class="card-title">{{ item.displayName }}</h3>
                      @if (item.displayName.toLowerCase() !== item.providerKey.toLowerCase()) {
                        <span class="provider-key">{{ item.providerKey }}</span>
                      }
                    </div>
                    @if (item.liveStatus === 'LIVE') {
                      <generic-badge tone="success" size="sm">
                        {{ 'admin.aiConsumption.providers.status.live' | t }}
                      </generic-badge>
                    } @else {
                      <generic-badge tone="neutral" size="sm">
                        {{ 'admin.aiConsumption.providers.status.declaredOnly' | t }}
                      </generic-badge>
                    }
                  </header>

                  <dl class="card-metrics">
                    <div class="metric">
                      <dt class="metric-label">
                        {{ 'admin.aiConsumption.providers.cards.funded' | t }}
                      </dt>
                      <dd class="metric-value">{{ item.funded }}</dd>
                    </div>
                    <div class="metric">
                      <dt class="metric-label">
                        {{ 'admin.aiConsumption.providers.cards.consumed' | t }}
                      </dt>
                      <dd class="metric-value">{{ item.consumed }}</dd>
                    </div>
                    <div class="metric">
                      <dt class="metric-label">
                        {{ 'admin.aiConsumption.providers.cards.remaining' | t }}
                      </dt>
                      <dd class="metric-value remaining">{{ item.remaining }}</dd>
                    </div>
                    <div class="metric">
                      <dt class="metric-label">
                        {{ 'admin.aiConsumption.providers.cards.consumedPct' | t }}
                      </dt>
                      <dd class="metric-value">{{ item.consumedPct }}</dd>
                    </div>
                  </dl>

                  <footer class="card-footer">
                    <div class="update-info">
                      <span class="update-label">
                        {{ 'admin.aiConsumption.providers.cards.lastUpdate' | t }}:
                      </span>
                      <span class="update-value">{{ item.lastUpdate ?? '—' }}</span>
                    </div>
                    <generic-button
                      variant="secondary"
                      size="sm"
                      [attr.aria-label]="
                        'admin.aiConsumption.providers.actions.setFundsAria'
                          | t: { provider: item.displayName }
                      "
                      (click)="openFundsDrawerByKey(item.providerKey)"
                    >
                      {{ 'admin.aiConsumption.providers.actions.setFunds' | t }}
                    </generic-button>
                  </footer>
                </article>
              </generic-card>
            }
          </div>
        }

        @if (filteredItems().length > pageSize()) {
          <div class="pagination-row">
            <generic-pagination
              [noun]="'admin.aiConsumption.providers.pagination.noun' | t"
              [page]="page()"
              [pageSize]="pageSize()"
              [pageSizeOptions]="[6, 8, 12, 24]"
              [total]="filteredItems().length"
              [navLabel]="'admin.aiConsumption.providers.pagination.nav' | t"
              [previousLabel]="'admin.aiConsumption.providers.pagination.previous' | t"
              [nextLabel]="'admin.aiConsumption.providers.pagination.next' | t"
              [showingLabel]="'admin.aiConsumption.providers.pagination.showing' | t"
              [ofLabel]="'admin.aiConsumption.providers.pagination.of' | t"
              (pageChange)="onPageChange($event)"
              (pageSizeChange)="onPageSizeChange($event)"
            />
          </div>
        }
      </app-consumption-state>

      <app-provider-funds-drawer #fundsDrawer (fundsUpdated)="onFundsUpdated($event)" />
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    .providers-page {
      display: flex;
      flex-direction: column;
      gap: var(--space-4, 1.25rem);
    }

    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: var(--space-3, 0.75rem);
      flex-wrap: wrap;
      padding-bottom: var(--space-2, 0.5rem);
    }

    .header-intro {
      display: flex;
      flex-direction: column;
      gap: var(--space-1, 0.25rem);
      min-width: 0;
    }

    .page-title {
      font-size: var(--fs-title-2, 1.25rem);
      font-weight: 700;
      margin: 0;
      color: var(--tpi-text);
      line-height: 1.2;
    }

    .page-subtitle {
      font-size: var(--fs-small, 0.875rem);
      color: var(--tpi-text-secondary);
      margin: 0;
      line-height: 1.35;
    }

    .header-actions {
      display: flex;
      align-items: center;
      gap: var(--space-3, 0.75rem);
      flex-shrink: 0;
    }

    .filters-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3, 0.75rem);
      padding: var(--space-3, 0.75rem) var(--space-4, 1rem);
      background: var(--tpi-surface);
      border: 1px solid var(--tpi-border);
      border-radius: var(--radius-card, 6px);
    }

    .filter-search {
      flex: 1 1 16rem;
      min-width: min(100%, 14rem);
    }

    .filter-controls {
      display: flex;
      align-items: center;
      gap: var(--space-3, 0.75rem);
      flex-wrap: wrap;
    }

    .filter-item {
      min-width: 11rem;
    }

    .table-container {
      width: 100%;
      margin-top: var(--space-2, 0.5rem);
      overflow-x: auto;
    }

    .provider-cell {
      display: flex;
      flex-direction: column;
      gap: var(--space-1, 0.125rem);
      min-width: 0;
    }

    .provider-name {
      font-weight: 600;
      color: var(--tpi-text);
      overflow-wrap: anywhere;
      word-break: break-word;
      line-height: 1.35;
    }

    .provider-key {
      font-size: var(--fs-small, 0.75rem);
      color: var(--tpi-text-secondary);
      font-family: var(--font-mono, ui-monospace, monospace);
      overflow-wrap: anywhere;
      word-break: break-word;
    }

    .amount-cell {
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }

    .amount-cell.remaining {
      color: var(--tpi-primary);
      font-weight: 600;
    }

    .update-date {
      font-size: var(--fs-small, 0.8125rem);
      color: var(--tpi-text-secondary);
      line-height: 1.35;
      overflow-wrap: normal;
    }

    .muted {
      color: var(--tpi-text-secondary);
    }

    .actions-cell {
      display: flex;
      justify-content: flex-end;
      align-items: center;
      white-space: nowrap;
      width: 100%;
    }

    .cards-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr));
      gap: var(--space-3, 1rem);
      margin-top: var(--space-2, 0.5rem);
      align-items: stretch;
    }

    .provider-card {
      display: grid;
      height: 100%;
    }

    .card-content {
      display: flex;
      flex-direction: column;
      height: 100%;
      padding: var(--space-4, 1.25rem);
      gap: var(--space-3, 1rem);
      box-sizing: border-box;
    }

    .card-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: var(--space-2, 0.5rem);
    }

    .card-identity {
      display: flex;
      flex-direction: column;
      gap: var(--space-1, 0.125rem);
      min-width: 0;
    }

    .card-title {
      font-size: var(--fs-title-3, 1.125rem);
      font-weight: 600;
      margin: 0;
      color: var(--tpi-text);
      overflow-wrap: anywhere;
      line-height: 1.3;
    }

    .card-metrics {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: var(--space-3, 0.75rem);
      margin: 0;
      padding: var(--space-3, 0.75rem) 0;
      border-top: 1px solid var(--tpi-border);
      border-bottom: 1px solid var(--tpi-border);
    }

    .metric {
      display: flex;
      flex-direction: column;
      gap: var(--space-1, 0.125rem);
    }

    .metric-label {
      font-size: var(--fs-small, 0.75rem);
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--tpi-text-secondary);
    }

    .metric-value {
      margin: 0;
      font-size: var(--fs-title-3, 0.9375rem);
      font-weight: 600;
      color: var(--tpi-text);
      font-variant-numeric: tabular-nums;
    }

    .metric-value.remaining {
      color: var(--tpi-primary);
    }

    .card-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: var(--space-2, 0.5rem);
      margin-top: auto;
      padding-top: var(--space-1, 0.25rem);
    }

    .update-info {
      display: flex;
      flex-direction: column;
      gap: var(--space-1, 0.125rem);
      font-size: var(--fs-small, 0.75rem);
      color: var(--tpi-text-secondary);
    }

    .update-label {
      font-size: var(--fs-small, 0.6875rem);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

    .update-value {
      font-variant-numeric: tabular-nums;
    }

    .pagination-row {
      display: block;
      padding-block: var(--space-4, 1.5rem);
    }

    .no-results {
      padding: var(--space-4, 1.5rem);
      text-align: center;
      color: var(--tpi-text-secondary);
      font-size: var(--fs-small, 0.875rem);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConsumptionProvidersPageComponent {
  private readonly service = inject(AiConsumptionService);
  private readonly i18n = inject(I18nPort);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly fundsDrawer = viewChild<ProviderFundsDrawerComponent>('fundsDrawer');

  private readonly queryParamMap = toSignal(this.route.queryParamMap, { requireSync: true });

  /** Search query term */
  readonly searchTerm = computed(() => this.queryParamMap().get('search') ?? '');

  /** Filter by live status ('all', 'LIVE', 'DECLARED_ONLY') */
  readonly statusFilter = computed(() => this.queryParamMap().get('status') ?? 'all');

  /** Sort order */
  readonly sortBy = computed(() => this.queryParamMap().get('sort') ?? 'name-asc');

  /** Current zero-based page */
  readonly page = computed(() => {
    const p = parseInt(this.queryParamMap().get('page') ?? '0', 10);
    return Number.isNaN(p) || p < 0 ? 0 : p;
  });

  /** Page size */
  readonly pageSize = signal(8);

  /** Table by default; `view=cards` in the URL shows the cards. */
  readonly viewMode = computed<ViewMode>(() =>
    this.queryParamMap().get('view') === 'cards' ? 'cards' : 'list',
  );

  readonly query = this.service.providersResource();

  readonly rawItems = computed<ProviderConsumption[]>(() =>
    this.query.hasValue() ? (this.query.value()?.items ?? []) : [],
  );

  readonly filteredItems = computed<ProviderConsumption[]>(() => {
    let list = this.rawItems();

    const search = this.searchTerm().trim().toLowerCase();
    if (search) {
      list = list.filter(
        p =>
          p.displayName.toLowerCase().includes(search) ||
          p.providerKey.toLowerCase().includes(search),
      );
    }

    const status = this.statusFilter();
    if (status !== 'all') {
      list = list.filter(p => p.liveStatus === status);
    }

    const sort = this.sortBy();
    return [...list].sort((a, b) => {
      switch (sort) {
        case 'name-asc':
          return a.displayName.localeCompare(b.displayName);
        case 'name-desc':
          return b.displayName.localeCompare(a.displayName);
        case 'funded-desc':
          return (Number(b.fundedUsd) || 0) - (Number(a.fundedUsd) || 0);
        case 'consumed-desc':
          return (Number(b.consumedUsd) || 0) - (Number(a.consumedUsd) || 0);
        case 'remaining-desc':
          return (Number(b.remainingUsd) || 0) - (Number(a.remainingUsd) || 0);
        case 'remaining-asc':
          return (Number(a.remainingUsd) || 0) - (Number(b.remainingUsd) || 0);
        case 'lastUpdate-desc': {
          const timeA = a.lastFundsUpdate ? new Date(a.lastFundsUpdate.at).getTime() : 0;
          const timeB = b.lastFundsUpdate ? new Date(b.lastFundsUpdate.at).getTime() : 0;
          return timeB - timeA;
        }
        default:
          return 0;
      }
    });
  });

  /** Items alias for backward compatibility */
  readonly items = this.filteredItems;

  readonly paginatedItems = computed<ProviderConsumption[]>(() => {
    const all = this.filteredItems();
    const start = this.page() * this.pageSize();
    return all.slice(start, start + this.pageSize());
  });

  readonly problem = computed<ConsumptionProblem | null>(() => {
    const error = this.query.error();
    return error ? toConsumptionProblem(error) : null;
  });

  readonly statusOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      {
        value: 'all',
        label: this.i18n.t('admin.aiConsumption.providers.filters.statusAll'),
      },
      {
        value: 'LIVE',
        label: this.i18n.t('admin.aiConsumption.providers.status.live'),
      },
      {
        value: 'DECLARED_ONLY',
        label: this.i18n.t('admin.aiConsumption.providers.status.declaredOnly'),
      },
    ];
  });

  readonly sortOptions = computed<GenericSelectOption[]>(() => {
    this.i18n.lang();
    return [
      {
        value: 'name-asc',
        label: this.i18n.t('admin.aiConsumption.providers.filters.sortNameAsc'),
      },
      {
        value: 'name-desc',
        label: this.i18n.t('admin.aiConsumption.providers.filters.sortNameDesc'),
      },
      {
        value: 'funded-desc',
        label: this.i18n.t('admin.aiConsumption.providers.filters.sortFundedDesc'),
      },
      {
        value: 'consumed-desc',
        label: this.i18n.t('admin.aiConsumption.providers.filters.sortConsumedDesc'),
      },
      {
        value: 'remaining-desc',
        label: this.i18n.t('admin.aiConsumption.providers.filters.sortRemainingDesc'),
      },
      {
        value: 'remaining-asc',
        label: this.i18n.t('admin.aiConsumption.providers.filters.sortRemainingAsc'),
      },
      {
        value: 'lastUpdate-desc',
        label: this.i18n.t('admin.aiConsumption.providers.filters.sortLastUpdateDesc'),
      },
    ];
  });

  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      {
        key: 'provider',
        header: this.i18n.t('admin.aiConsumption.providers.columns.provider'),
        width: '24%',
      },
      {
        key: 'funded',
        header: this.i18n.t('admin.aiConsumption.providers.columns.funded'),
        align: 'right',
        width: '12%',
      },
      {
        key: 'consumed',
        header: this.i18n.t('admin.aiConsumption.providers.columns.consumed'),
        align: 'right',
        width: '12%',
      },
      {
        key: 'remaining',
        header: this.i18n.t('admin.aiConsumption.providers.columns.remaining'),
        align: 'right',
        width: '12%',
      },
      {
        key: 'consumedPct',
        header: this.i18n.t('admin.aiConsumption.providers.columns.consumedPct'),
        align: 'right',
        width: '10%',
      },
      {
        key: 'status',
        header: this.i18n.t('admin.aiConsumption.providers.columns.status'),
        width: '13%',
      },
      {
        key: 'lastUpdate',
        header: this.i18n.t('admin.aiConsumption.providers.columns.lastUpdate'),
        width: '13%',
      },
      {
        key: 'actions',
        header: this.i18n.t('admin.aiConsumption.providers.columns.actions'),
        align: 'right',
        width: '14%',
      },
    ];
  });

  /** Every provider formatted once for the active locale; the table and the cards both read it. */
  readonly cards = computed<ProviderView[]>(() => {
    const locale = this.i18n.locale();
    return this.paginatedItems().map(item => ({
      providerKey: item.providerKey,
      displayName: item.displayName,
      funded: formatUsd(item.fundedUsd, locale),
      consumed: formatUsd(item.consumedUsd, locale),
      remaining: formatUsd(item.remainingUsd, locale),
      consumedPct: formatPercent(percentOf(item.consumedUsd, item.fundedUsd), locale),
      liveStatus: item.liveStatus,
      lastUpdate: item.lastFundsUpdate ? formatDateTime(item.lastFundsUpdate.at, locale) : null,
    }));
  });

  readonly rows = computed<GenericTableRow[]>(() =>
    this.cards().map(card => ({ ...card, id: card.providerKey, provider: card.displayName })),
  );

  onViewModeChange(mode: ViewMode): void {
    this.navigate({ view: mode === 'cards' ? 'cards' : null });
  }

  onSearchChange(search: string): void {
    this.navigate({ search: search.trim() ? search.trim() : null, page: null });
  }

  onStatusFilterChange(status: string): void {
    this.navigate({ status: status !== 'all' ? status : null, page: null });
  }

  onSortChange(sort: string): void {
    this.navigate({ sort: sort !== 'name-asc' ? sort : null, page: null });
  }

  onPageChange(page: number): void {
    this.navigate({ page: page > 0 ? String(page) : null });
  }

  onPageSizeChange(size: number): void {
    this.pageSize.set(size);
    this.navigate({ page: null });
  }

  openFundsDrawer(provider: ProviderConsumption): void {
    this.fundsDrawer()?.openFor(provider);
  }

  protected openFundsDrawerByKey(providerKey: string): void {
    const provider = this.rawItems().find(p => p.providerKey === providerKey);
    if (provider) {
      this.openFundsDrawer(provider);
    }
  }

  onFundsUpdated(_updated: ProviderConsumption): void {
    this.query.reload();
  }

  /** Keeps the view and the filter in the URL, without a new history entry per click. */
  private navigate(queryParams: Record<string, string | null>): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}

/**
 * Date and time of a funds update in the given locale (the update is a moment, not a day), or the
 * value as it came when it is not a date.
 */
export function formatDateTime(isoString: string, locale: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return date.toLocaleString(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
