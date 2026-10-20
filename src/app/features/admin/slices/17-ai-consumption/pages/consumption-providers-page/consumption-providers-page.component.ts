import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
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
  GenericDropdown,
  GenericInput,
  GenericMenuItem,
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
import { HelpHintComponent } from '../../../../../../core/ui/help-hint/help-hint.component';
import { formatPercent, formatUsd, percentOf } from '../../data-access/decimal-usd';
import { ConsumptionProblem, toConsumptionProblem } from '../../data-access/consumption-error';
import { ProviderConsumption } from '../../data-access/ai-consumption.models';
import { AiConsumptionService } from '../../data-access/ai-consumption.service';
import { AI_CONSUMPTION_HELP_TOPICS } from '../../help-topics';
import { ConsumptionStateComponent } from '../../ui/consumption-state/consumption-state.component';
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

type SortDirection = 'asc' | 'desc';

/** Table column key to the field the `sort` query param names (`<field>-<direction>`). */
const SORT_FIELD_BY_COLUMN: Readonly<Record<string, string>> = {
  provider: 'name',
  funded: 'funded',
  consumed: 'consumed',
  remaining: 'remaining',
  consumedPct: 'consumedPct',
  status: 'status',
  lastUpdate: 'lastUpdate',
};

const DEFAULT_SORT = 'name-asc';

/** How long the search waits before it writes the query to the URL (filtering is immediate). */
export const SEARCH_DEBOUNCE_MS = 350;

/** Splits `funded-desc` into its field and direction; anything but `desc` is ascending. */
function parseSort(sort: string): { field: string; direction: SortDirection } {
  const cut = sort.lastIndexOf('-');
  const field = cut > 0 ? sort.slice(0, cut) : sort;
  return { field, direction: sort.slice(cut + 1) === 'desc' ? 'desc' : 'asc' };
}

/** The value a provider is ordered by under a sort field: text for names, numbers otherwise. */
function sortValue(item: ProviderConsumption, field: string): string | number {
  switch (field) {
    case 'name':
      return item.displayName;
    case 'funded':
      return Number(item.fundedUsd) || 0;
    case 'consumed':
      return Number(item.consumedUsd) || 0;
    case 'remaining':
      return Number(item.remainingUsd) || 0;
    case 'consumedPct':
      return percentOf(item.consumedUsd, item.fundedUsd) ?? 0;
    case 'status':
      return item.liveStatus;
    case 'lastUpdate':
      return item.lastFundsUpdate ? new Date(item.lastFundsUpdate.at).getTime() || 0 : 0;
    default:
      return 0;
  }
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
    GenericDropdown,
    GenericInput,
    GenericPagination,
    GenericSelect,
    GenericTable,
    GenericTableCell,
    GenericViewToggle,
    TPipe,
    ConsumptionStateComponent,
    HelpHintComponent,
    ProviderFundsDrawerComponent,
  ],
  template: `
    <section class="providers-page" aria-labelledby="providers-page-title">
      <header class="page-header">
        <div class="header-intro">
          <div class="title-row">
            <h1 id="providers-page-title" class="page-title">
              {{ 'admin.aiConsumption.providers.title' | t }}
            </h1>
            <app-help-hint [topic]="help.estimatedAmounts" />
          </div>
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
              (sortChange)="onTableSortChange($event)"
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
                <span class="amount-cell">{{ row['fundedLabel'] }}</span>
              </ng-template>

              <ng-template genericTableCell="consumed" let-row>
                <span class="amount-cell">{{ row['consumedLabel'] }}</span>
              </ng-template>

              <ng-template genericTableCell="remaining" let-row>
                <span class="amount-cell remaining">{{ row['remainingLabel'] }}</span>
              </ng-template>

              <ng-template genericTableCell="consumedPct" let-row>
                <span class="amount-cell">{{ row['consumedPctLabel'] }}</span>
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
                @if (row['lastUpdateLabel']; as update) {
                  <span class="update-date">{{ update }}</span>
                } @else {
                  <span class="muted">â€”</span>
                }
              </ng-template>

              <ng-template genericTableCell="actions" let-row>
                <div class="actions-cell">
                  <generic-dropdown
                    iconOnly
                    align="right"
                    [attr.data-row-key]="row.id"
                    [label]="
                      'admin.aiConsumption.providers.actions.rowActionsAria'
                        | t: { provider: row['displayName'] }
                    "
                    [items]="rowMenuItems()"
                    (itemSelect)="onRowAction(row.id, $event.id)"
                  />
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
                      <span class="update-value">{{ item.lastUpdate ?? 'â€”' }}</span>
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
              [pageSizeOptions]="[10, 12, 20]"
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

    /* A heading and its help, side by side: the button is beside the heading, never inside it. */
    .title-row {
      display: flex;
      flex-shrink: 0;
      align-items: center;
      gap: var(--space-1);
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
  private readonly destroyRef = inject(DestroyRef);

  protected readonly help = AI_CONSUMPTION_HELP_TOPICS;

  readonly fundsDrawer = viewChild<ProviderFundsDrawerComponent>('fundsDrawer');

  private readonly queryParamMap = toSignal(this.route.queryParamMap, { requireSync: true });

  /**
   * Text of the search box. It is the local source of truth while the admin types and only
   * follows the URL on external changes, so a resolved navigation never rewrites the field
   * mid-typing (that made the input lose focus after each letter).
   */
  readonly searchTerm = signal('');

  /** Last query written to the URL, so a stale navigation cannot overwrite what is being typed. */
  private appliedSearch = '';

  /** Pending debounce for writing the query into the URL; `undefined` when nothing is pending. */
  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  /** Filter by live status ('all', 'LIVE', 'DECLARED_ONLY') */
  readonly statusFilter = computed(() => this.queryParamMap().get('status') ?? 'all');

  /** Sort order */
  readonly sortBy = computed(() => this.queryParamMap().get('sort') ?? DEFAULT_SORT);

  private readonly table = viewChild(GenericTable);

  constructor() {
    this.destroyRef.onDestroy(() => this.cancelPendingSearch());
    // The box follows the URL only on external changes (deep link, back/forward). Our own writes
    // are mirrored in `appliedSearch`, so a resolved navigation never overwrites the typing.
    effect(() => {
      const urlSearch = this.queryParamMap().get('search') ?? '';
      if (urlSearch !== this.appliedSearch) {
        this.appliedSearch = urlSearch;
        this.searchTerm.set(urlSearch);
      }
    });
    // The kit marks the sorted column from its own state; the URL (also set by the sort select)
    // is the source of truth, so the header arrow follows it.
    effect(() => {
      const table = this.table();
      if (!table) {
        return;
      }
      const { field, direction } = parseSort(this.sortBy());
      const column = Object.keys(SORT_FIELD_BY_COLUMN).find(
        key => SORT_FIELD_BY_COLUMN[key] === field,
      );
      table.sortKey.set(column ?? '');
      table.sortDir.set(direction);
    });
  }

  /** Current zero-based page, kept inside the pages the filtered list still has. */
  readonly page = computed(() => {
    const p = parseInt(this.queryParamMap().get('page') ?? '0', 10);
    const requested = Number.isNaN(p) || p < 0 ? 0 : p;
    const lastPage = Math.max(0, Math.ceil(this.filteredItems().length / this.pageSize()) - 1);
    return Math.min(requested, lastPage);
  });

  /** Page size */
  readonly pageSize = signal(10);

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

    const { field, direction } = parseSort(this.sortBy());
    const factor = direction === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      const left = sortValue(a, field);
      const right = sortValue(b, field);
      if (typeof left === 'number' && typeof right === 'number') {
        return (left - right) * factor;
      }
      return String(left).localeCompare(String(right)) * factor;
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

  /** Entries of the three-dots menu of every table row. */
  readonly rowMenuItems = computed<GenericMenuItem[]>(() => {
    this.i18n.lang();
    return [
      { id: 'setFunds', label: this.i18n.t('admin.aiConsumption.providers.actions.setFunds') },
    ];
  });

  readonly columns = computed<GenericTableColumn[]>(() => {
    this.i18n.lang();
    return [
      {
        key: 'provider',
        sortable: true,
        header: this.i18n.t('admin.aiConsumption.providers.columns.provider'),
        width: '24%',
      },
      {
        key: 'funded',
        sortable: true,
        header: this.i18n.t('admin.aiConsumption.providers.columns.funded'),
        align: 'right',
        width: '12%',
      },
      {
        key: 'consumed',
        sortable: true,
        header: this.i18n.t('admin.aiConsumption.providers.columns.consumed'),
        align: 'right',
        width: '12%',
      },
      {
        key: 'remaining',
        sortable: true,
        header: this.i18n.t('admin.aiConsumption.providers.columns.remaining'),
        align: 'right',
        width: '12%',
      },
      {
        key: 'consumedPct',
        sortable: true,
        header: this.i18n.t('admin.aiConsumption.providers.columns.consumedPct'),
        align: 'right',
        width: '10%',
      },
      {
        key: 'status',
        sortable: true,
        header: this.i18n.t('admin.aiConsumption.providers.columns.status'),
        width: '13%',
      },
      {
        key: 'lastUpdate',
        sortable: true,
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

  /**
   * One row per card. The column keys hold the raw value the kit sorts the page by (numbers sort
   * as numbers); what the cells show is the formatted `*Label` beside it.
   */
  readonly rows = computed<GenericTableRow[]>(() => {
    const items = this.paginatedItems();
    return this.cards().map((card, index) => ({
      id: card.providerKey,
      providerKey: card.providerKey,
      displayName: card.displayName,
      liveStatus: card.liveStatus,
      provider: card.displayName,
      funded: sortValue(items[index], 'funded'),
      consumed: sortValue(items[index], 'consumed'),
      remaining: sortValue(items[index], 'remaining'),
      consumedPct: sortValue(items[index], 'consumedPct'),
      status: card.liveStatus,
      lastUpdate: sortValue(items[index], 'lastUpdate'),
      fundedLabel: card.funded,
      consumedLabel: card.consumed,
      remainingLabel: card.remaining,
      consumedPctLabel: card.consumedPct,
      lastUpdateLabel: card.lastUpdate,
    }));
  });

  onViewModeChange(mode: ViewMode): void {
    this.navigate({ view: mode === 'cards' ? 'cards' : null });
  }

  /** Filters on every keystroke; only the URL write waits for a pause in the typing. */
  onSearchChange(search: string): void {
    this.searchTerm.set(search);
    this.cancelPendingSearch();
    this.searchTimer = setTimeout(() => this.applySearch(), SEARCH_DEBOUNCE_MS);
  }

  onStatusFilterChange(status: string): void {
    this.navigate({ status: status !== 'all' ? status : null, page: null });
  }

  onSortChange(sort: string): void {
    this.navigate({ sort: sort !== DEFAULT_SORT ? sort : null, page: null });
  }

  /** A click on a column header: the page orders every provider, not only the visible page. */
  onTableSortChange(event: { key: string; direction: SortDirection }): void {
    const field = SORT_FIELD_BY_COLUMN[event.key];
    if (field) {
      this.onSortChange(`${field}-${event.direction}`);
    }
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

  protected onRowAction(providerKey: string, actionId: string): void {
    if (actionId === 'setFunds') {
      this.openFundsDrawerByKey(providerKey);
    }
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

  /** Writes the typed query to the URL once, after the pause. */
  private applySearch(): void {
    this.cancelPendingSearch();
    const query = this.searchTerm().trim();
    if (query === this.appliedSearch) {
      return;
    }
    this.appliedSearch = query;
    this.navigate({ search: query || null, page: null });
  }

  private cancelPendingSearch(): void {
    clearTimeout(this.searchTimer);
    this.searchTimer = undefined;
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
