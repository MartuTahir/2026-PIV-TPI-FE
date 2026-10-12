import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCard,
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

/** Local storage key used to persist view preference per list-views design guidelines. */
export const CONSUMPTION_PROVIDERS_VIEW_STORAGE_KEY = 'tpi.view.admin.consumption-providers';

/** Safely reads the user view preference from localStorage. */
export function readConsumptionProvidersViewPreference(): ViewMode {
  try {
    const val = localStorage.getItem(CONSUMPTION_PROVIDERS_VIEW_STORAGE_KEY);
    return val === 'cards' || val === 'list' ? val : 'list';
  } catch {
    return 'list';
  }
}

/** Safely persists the user view preference to localStorage. */
export function writeConsumptionProvidersViewPreference(mode: ViewMode): void {
  try {
    localStorage.setItem(CONSUMPTION_PROVIDERS_VIEW_STORAGE_KEY, mode);
  } catch {
    // Ignore restricted storage environments
  }
}

/**
 * Administration screen: Balance per provider.
 * Route: /admin/ai-consumption/providers
 *
 * Displays AI providers with their current funded balance, consumed cost, remaining funds,
 * and live credit state. Allows administrators to update funded balance via a side drawer
 * with idempotent mutations.
 */
@Component({
  selector: 'app-consumption-providers-page',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCard,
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
        <div>
          <h2 id="providers-page-title" class="page-title">
            {{ 'admin.aiConsumption.providers.title' | t }}
          </h2>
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
        <label class="checkbox-label">
          <input
            type="checkbox"
            class="checkbox-control"
            [checked]="includeNonAi()"
            (change)="onIncludeNonAiChange($event)"
          />
          <span>{{ 'admin.aiConsumption.providers.includeNonAi' | t }}</span>
        </label>
      </div>

      <app-consumption-state
        [loading]="query.isLoading()"
        [problem]="problem()"
        [empty]="items().length === 0"
        [emptyTitleKey]="'admin.aiConsumption.providers.emptyTitle'"
        [emptyDescriptionKey]="'admin.aiConsumption.providers.emptyDescription'"
        (retry)="query.reload()"
      >
        <app-estimated-amounts-note />

        @if (viewMode() === 'list') {
          <div class="table-container">
            <generic-table
              [columns]="columns()"
              [rows]="rows()"
              [searchable]="false"
              [pageSize]="20"
            >
              <ng-template genericTableCell="provider" let-row>
                <div class="provider-cell">
                  <span class="provider-name">{{ row['displayName'] }}</span>
                  <span class="provider-key">{{ row['providerKey'] }}</span>
                </div>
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
                  <span class="update-date">{{ formatDate(update) }}</span>
                } @else {
                  <span class="muted">—</span>
                }
              </ng-template>

              <ng-template genericTableCell="actions" let-row>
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
              </ng-template>
            </generic-table>
          </div>
        } @else {
          <div class="cards-grid" role="list">
            @for (item of items(); track item.providerKey) {
              <generic-card role="listitem" class="provider-card">
                <div class="card-header">
                  <div>
                    <h3 class="card-title">{{ item.displayName }}</h3>
                    <span class="provider-key">{{ item.providerKey }}</span>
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
                </div>

                <div class="card-metrics">
                  <div class="metric">
                    <span class="metric-label">
                      {{ 'admin.aiConsumption.providers.cards.funded' | t }}
                    </span>
                    <span class="metric-value">{{ formatAmount(item.fundedUsd) }}</span>
                  </div>
                  <div class="metric">
                    <span class="metric-label">
                      {{ 'admin.aiConsumption.providers.cards.consumed' | t }}
                    </span>
                    <span class="metric-value">{{ formatAmount(item.consumedUsd) }}</span>
                  </div>
                  <div class="metric">
                    <span class="metric-label">
                      {{ 'admin.aiConsumption.providers.cards.remaining' | t }}
                    </span>
                    <span class="metric-value remaining">
                      {{ formatAmount(item.remainingUsd) }}
                    </span>
                  </div>
                  <div class="metric">
                    <span class="metric-label">
                      {{ 'admin.aiConsumption.providers.cards.consumedPct' | t }}
                    </span>
                    <span class="metric-value">
                      {{ formatPercentValue(item.consumedUsd, item.fundedUsd) }}
                    </span>
                  </div>
                </div>

                <div class="card-footer">
                  <span class="update-info">
                    @if (item.lastFundsUpdate; as update) {
                      {{ 'admin.aiConsumption.providers.cards.lastUpdate' | t }}:
                      {{ formatDate(update.at) }}
                    } @else {
                      {{ 'admin.aiConsumption.providers.cards.lastUpdate' | t }}: —
                    }
                  </span>
                  <generic-button
                    variant="secondary"
                    size="sm"
                    [attr.aria-label]="
                      'admin.aiConsumption.providers.actions.setFundsAria'
                        | t: { provider: item.displayName }
                    "
                    (click)="openFundsDrawer(item)"
                  >
                    {{ 'admin.aiConsumption.providers.actions.setFunds' | t }}
                  </generic-button>
                </div>
              </generic-card>
            }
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
      align-items: center;
      padding: 0.75rem 1rem;
      background: var(--tpi-surface, #1e1f21);
      border: 1px solid var(--tpi-border, #282f3d);
      border-radius: 6px;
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

    .table-container {
      margin-top: 1rem;
    }

    .provider-cell {
      display: flex;
      flex-direction: column;
      gap: 0.125rem;
    }

    .provider-name {
      font-weight: 600;
      color: var(--tpi-text, #f8fafc);
    }

    .provider-key {
      font-size: 0.75rem;
      color: var(--tpi-text-secondary, #94a3b8);
      font-family: monospace;
    }

    .update-date {
      font-size: 0.8125rem;
      color: var(--tpi-text-secondary, #94a3b8);
    }

    .muted {
      color: var(--tpi-text-secondary, #94a3b8);
    }

    .cards-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
      gap: 1rem;
      margin-top: 1rem;
    }

    .provider-card {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      padding: 1.25rem;
    }

    .card-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 0.5rem;
    }

    .card-title {
      font-size: 1.125rem;
      font-weight: 600;
      margin: 0;
      color: var(--tpi-text, #f8fafc);
    }

    .card-metrics {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.75rem;
    }

    .metric {
      display: flex;
      flex-direction: column;
      gap: 0.125rem;
    }

    .metric-label {
      font-size: 0.75rem;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--tpi-text-secondary, #94a3b8);
    }

    .metric-value {
      font-size: 0.9375rem;
      font-weight: 600;
      color: var(--tpi-text, #f8fafc);
    }

    .metric-value.remaining {
      color: var(--tpi-primary, #60a5fa);
    }

    .card-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.5rem;
      margin-top: auto;
      padding-top: 0.75rem;
      border-top: 1px solid var(--tpi-border, #282f3d);
    }

    .update-info {
      font-size: 0.75rem;
      color: var(--tpi-text-secondary, #94a3b8);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConsumptionProvidersPageComponent {
  private readonly service = inject(AiConsumptionService);
  private readonly i18n = inject(I18nPort);

  readonly fundsDrawer = viewChild<ProviderFundsDrawerComponent>('fundsDrawer');

  readonly includeNonAi = signal<boolean>(false);
  readonly viewMode = signal<ViewMode>(readConsumptionProvidersViewPreference());

  readonly query = this.service.providersResource(this.includeNonAi);

  readonly items = computed<ProviderConsumption[]>(() =>
    this.query.hasValue() ? (this.query.value()?.items ?? []) : [],
  );

  readonly problem = computed<ConsumptionProblem | null>(() => {
    const error = this.query.error();
    return error ? toConsumptionProblem(error) : null;
  });

  readonly columns = computed<GenericTableColumn[]>(() => [
    {
      key: 'provider',
      header: this.i18n.t('admin.aiConsumption.providers.columns.provider'),
      width: '24%',
    },
    {
      key: 'funded',
      header: this.i18n.t('admin.aiConsumption.providers.columns.funded'),
      align: 'right',
      width: '13%',
    },
    {
      key: 'consumed',
      header: this.i18n.t('admin.aiConsumption.providers.columns.consumed'),
      align: 'right',
      width: '13%',
    },
    {
      key: 'remaining',
      header: this.i18n.t('admin.aiConsumption.providers.columns.remaining'),
      align: 'right',
      width: '13%',
    },
    {
      key: 'consumedPct',
      header: this.i18n.t('admin.aiConsumption.providers.columns.consumedPct'),
      align: 'right',
      width: '11%',
    },
    {
      key: 'status',
      header: this.i18n.t('admin.aiConsumption.providers.columns.status'),
      width: '12%',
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
      width: '1%',
    },
  ]);

  readonly rows = computed<GenericTableRow[]>(() => {
    const locale = this.i18n.locale();
    return this.items().map(item => {
      const pct = percentOf(item.consumedUsd, item.fundedUsd);
      return {
        id: item.providerKey,
        provider: item.displayName,
        providerKey: item.providerKey,
        displayName: item.displayName,
        funded: formatUsd(item.fundedUsd, locale),
        consumed: formatUsd(item.consumedUsd, locale),
        remaining: formatUsd(item.remainingUsd, locale),
        consumedPct: formatPercent(pct, locale),
        liveStatus: item.liveStatus,
        lastUpdate: item.lastFundsUpdate ? item.lastFundsUpdate.at : null,
      };
    });
  });

  onViewModeChange(mode: ViewMode): void {
    this.viewMode.set(mode);
    writeConsumptionProvidersViewPreference(mode);
  }

  protected onIncludeNonAiChange(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.includeNonAi.set(checked);
  }

  openFundsDrawer(provider: ProviderConsumption): void {
    this.fundsDrawer()?.openFor(provider);
  }

  protected openFundsDrawerByKey(providerKey: string): void {
    const provider = this.items().find(p => p.providerKey === providerKey);
    if (provider) {
      this.openFundsDrawer(provider);
    }
  }

  onFundsUpdated(_updated: ProviderConsumption): void {
    this.query.reload();
  }

  protected formatAmount(amount: string): string {
    return formatUsd(amount, this.i18n.locale());
  }

  protected formatPercentValue(consumed: string, funded: string): string {
    const pct = percentOf(consumed, funded);
    return formatPercent(pct, this.i18n.locale());
  }

  protected formatDate(isoString: string): string {
    try {
      const date = new Date(isoString);
      return date.toLocaleDateString(this.i18n.locale(), {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    } catch {
      return isoString;
    }
  }
}
