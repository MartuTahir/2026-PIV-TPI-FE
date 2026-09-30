import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';

import {
  ArcadeTone,
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericCoinCounter,
  GenericEmptyState,
  GenericIcon,
  GenericIconName,
  GenericInput,
  GenericSpinner,
  GenericStat,
  GenericTabItem,
  GenericTabs,
} from '@2026-p4-fe/ui';

import { PermissionsService } from '../../../../core/services/permissions.service';
import { CatalogManageService, mapOffer } from '../../data-access/catalog-manage.service';
import { ItemType } from '../../data-access/catalog-manage.models';
import { isMarketForbidden, marketErrorMessage } from '../../data-access/market-api-error';
import { describeItemType } from '../../data-access/offer-effect.text';
import { ManageForbiddenStateComponent } from '../../ui/manage-forbidden-state';

type StatusFilter = 'ALL' | 'ACTIVE' | 'INACTIVE';

/**
 * Professor-facing course catalog management dashboard.
 * Provides category tabs, quick statistics, status filtering, search,
 * and comprehensive cards for each course offer. `courseId` is bound
 * from the route (see `marketplace.routes.ts`), mirroring how the
 * courses feature reads its own `:courseId` param.
 */
@Component({
  selector: 'app-catalog-manage-page',
  standalone: true,
  imports: [
    GenericEmptyState,
    GenericCallout,
    GenericButton,
    GenericSpinner,
    GenericTabs,
    GenericCard,
    GenericBadge,
    GenericStat,
    GenericCoinCounter,
    GenericInput,
    GenericIcon,
    ManageForbiddenStateComponent,
  ],
  template: `
    @if (forbidden()) {
      <app-manage-forbidden-state />
    } @else {
      <section class="marketplace-dashboard">
        <!-- Header with action -->
        <header class="dashboard-header">
          <div class="header-titles">
            <generic-badge tone="cyan" appearance="outline" size="sm">
              GESTIÓN DEL MERCADO
            </generic-badge>
            <h2>Gestión del catálogo</h2>
            <p class="subtitle">
              Configurá los escudos, potenciadores y vidas que pueden comprar los alumnos del curso.
            </p>
          </div>
          <div class="header-actions">
            <generic-button variant="green" (click)="goToPublish()">
              + Publicar oferta
            </generic-button>
          </div>
        </header>

        <!-- Stats Overview -->
        <div class="stats-row">
          <generic-stat
            label="Ofertas"
            [value]="offers().length"
            hint="En el catálogo"
            tone="cyan"
            icon="scroll"
          />
          <generic-stat
            label="Activas en la tienda"
            [value]="activeOffersCount()"
            hint="Visibles para los alumnos"
            tone="green"
            icon="check"
          />
          <generic-stat
            label="Unidades vendidas"
            [value]="totalUnitsSold()"
            hint="Compras completadas"
            tone="gold"
            icon="coin"
          />
        </div>

        <!-- Category Tabs -->
        <div class="tabs-wrapper">
          <generic-tabs [tabs]="categoryTabs" [(activeId)]="selectedCategory" />
        </div>

        <!-- Controls & Search Bar -->
        <div class="filter-toolbar">
          <div class="search-box">
            <generic-input
              label=""
              placeholder="Buscá por nombre o descripción..."
              [value]="searchQuery()"
              (valueChange)="searchQuery.set($event)"
            />
          </div>

          <div class="status-pills">
            <generic-button
              [variant]="statusFilter() === 'ALL' ? 'cyan' : 'ghost'"
              size="sm"
              (click)="statusFilter.set('ALL')"
            >
              Todas ({{ filteredByCategoryOffers().length }})
            </generic-button>
            <generic-button
              [variant]="statusFilter() === 'ACTIVE' ? 'cyan' : 'ghost'"
              size="sm"
              (click)="statusFilter.set('ACTIVE')"
            >
              Activas ({{ countByStatus('ACTIVE') }})
            </generic-button>
            <generic-button
              [variant]="statusFilter() === 'INACTIVE' ? 'cyan' : 'ghost'"
              size="sm"
              (click)="statusFilter.set('INACTIVE')"
            >
              Inactivas ({{ countByStatus('INACTIVE') }})
            </generic-button>
          </div>
        </div>

        <!-- Content Area -->
        @if (catalog.isLoading()) {
          <div class="loading-box">
            <generic-spinner label="Cargando ofertas..." />
          </div>
        } @else if (errorMessage(); as message) {
          <generic-callout tone="red" title="No pudimos cargar el catálogo">
            <p>{{ message }}</p>
            <generic-button variant="ghost" size="sm" (click)="catalog.reload()">
              Reintentar
            </generic-button>
          </generic-callout>
        } @else if (displayedOffers().length === 0) {
          <generic-empty-state
            title="No hay ofertas"
            description="Ninguna oferta coincide con la categoría y la búsqueda elegidas."
          />
        } @else {
          <div class="offers-grid">
            @for (offer of displayedOffers(); track offer.id) {
              <generic-card
                [tone]="getCardTone(offer.itemType)"
                padding="md"
                class="catalog-item-card"
                [class.card-inactive]="!offer.active"
              >
                <div class="item-card-layout">
                  <!-- Card Header -->
                  <div class="item-header-row">
                    <div class="item-avatar-badge">
                      <generic-icon [name]="getItemIcon(offer.itemType)" [size]="24" />
                    </div>
                    <div class="item-header-tags">
                      <generic-badge
                        [tone]="getCardTone(offer.itemType)"
                        appearance="solid"
                        size="sm"
                      >
                        {{ itemTypeLabel(offer.itemType) }}
                      </generic-badge>
                      <generic-badge
                        [tone]="offer.active ? 'green' : 'red'"
                        appearance="outline"
                        size="sm"
                      >
                        {{ offer.active ? 'Activa' : 'Inactiva' }}
                      </generic-badge>
                    </div>
                  </div>

                  <!-- Card Title & Description -->
                  <div class="item-main-info">
                    <h3 class="item-title">
                      <span class="item-id">#{{ offer.id }}</span>
                      {{ offer.customName }}
                    </h3>
                    <p class="item-desc">
                      {{ offer.customDescription || 'Sin descripción.' }}
                    </p>
                  </div>

                  <!-- Effect Summary Pill: the slot keeps its height even without a summary -->
                  <div class="effect-slot">
                    @if (offer.effectSummary) {
                      <div class="effect-chip" [attr.data-type]="offer.itemType">
                        <generic-icon name="star" [size]="14" />
                        <span class="chip-text">{{ offer.effectSummary }}</span>
                      </div>
                    }
                  </div>

                  <!-- Price & Stock Stats Panel -->
                  <div class="item-economics-panel">
                    <div class="eco-col">
                      <span class="eco-label">Precio</span>
                      <generic-coin-counter [count]="offer.coinPrice" size="sm" />
                    </div>
                    <div class="eco-col">
                      <span class="eco-label">Stock</span>
                      <span class="eco-val">
                        @if (offer.totalStock) {
                          <strong>{{ offer.availableStock }}</strong>
                          / {{ offer.totalStock }}
                        } @else {
                          <generic-badge tone="cyan" appearance="outline" size="sm">
                            Ilimitado
                          </generic-badge>
                        }
                      </span>
                    </div>
                    <div class="eco-col">
                      <span class="eco-label">Vendidas</span>
                      <span class="eco-val sold-val">{{ offer.unitsSold }}</span>
                    </div>
                  </div>

                  <!-- Card Footer Action -->
                  <div class="item-footer">
                    <generic-button variant="cyan" size="sm" (click)="editOffer(offer.id)">
                      Editar oferta
                    </generic-button>
                  </div>
                </div>
              </generic-card>
            }
          </div>
        }
      </section>
    }
  `,
  styles: [
    `
      :host {
        display: block;
        padding: 1.5rem;
        max-width: 1400px;
        margin: 0 auto;
        font-family: var(--font-arcade), sans-serif;
      }
      .marketplace-dashboard {
        display: grid;
        gap: 1.5rem;
      }
      .dashboard-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        flex-wrap: wrap;
        gap: 1.25rem;
        padding-bottom: 1rem;
        border-bottom: 1px solid var(--border-subtle);
      }
      .header-titles h2 {
        margin: 0.35rem 0 0;
        font-size: 1.6rem;
        font-weight: 700;
        color: var(--text-primary);
      }
      .subtitle {
        margin: 0.25rem 0 0;
        font-size: 0.9rem;
        color: var(--text-muted);
      }
      .stats-row {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
        gap: 1rem;
      }
      .tabs-wrapper {
        background: var(--bg-surface);
        border: 1px solid var(--border-subtle);
        border-radius: 4px;
        padding: 0.5rem 0.75rem;
      }
      .filter-toolbar {
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 1rem;
      }
      .search-box {
        flex: 1;
        min-width: 260px;
        max-width: 420px;
      }
      .status-pills {
        display: flex;
        gap: 0.35rem;
      }
      .loading-box {
        padding: 3rem;
        display: flex;
        justify-content: center;
      }
      .offers-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
        gap: 1.25rem;
      }
      .catalog-item-card {
        display: flex;
        flex-direction: column;
        transition: transform 0.15s ease;
      }
      .catalog-item-card:hover {
        transform: translateY(-2px);
      }
      .card-inactive {
        opacity: 0.75;
      }
      .item-card-layout {
        display: flex;
        flex-direction: column;
        height: 100%;
        gap: 0.85rem;
      }
      .item-header-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      .item-avatar-badge {
        width: 2.75rem;
        height: 2.75rem;
        border-radius: 4px;
        background: var(--bg-surface-alt);
        border: 1px solid var(--border-subtle);
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .item-header-tags {
        display: flex;
        gap: 0.35rem;
      }
      .item-main-info {
        flex: 1;
      }
      /* Fixed-height text slots keep every card the same size (GenericCard cannot stretch). */
      .item-title {
        margin: 0 0 0.35rem;
        font-size: 1.05rem;
        font-weight: 700;
        color: var(--text-primary);
        line-height: 1.3;
        height: 2lh;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
      .item-id {
        color: var(--text-muted);
        font-weight: 500;
      }
      .item-desc {
        margin: 0;
        font-size: 0.825rem;
        color: var(--text-muted);
        line-height: 1.4;
        height: 2lh;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
      .effect-slot {
        font-size: 0.775rem;
        line-height: 1.35;
        height: calc(2lh + 0.8rem + 2px);
      }
      .effect-chip {
        height: 100%;
        box-sizing: border-box;
        display: flex;
        align-items: center;
        gap: 0.4rem;
        background: color-mix(in srgb, var(--accent-secondary) 10%, transparent);
        border: 1px solid var(--border-subtle);
        padding: 0.4rem 0.6rem;
        border-radius: 4px;
        font-weight: 600;
        color: var(--accent-secondary);
      }
      .chip-text {
        display: -webkit-box;
        -webkit-line-clamp: 2;
        line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
      .item-economics-panel {
        display: flex;
        justify-content: space-between;
        align-items: center;
        background: var(--bg-surface-alt);
        border: 1px solid var(--border-subtle);
        border-radius: 4px;
        padding: 0.5rem 0.75rem;
      }
      .eco-col {
        display: flex;
        flex-direction: column;
        gap: 0.15rem;
      }
      .eco-label {
        font-size: 0.675rem;
        text-transform: uppercase;
        color: var(--text-muted);
      }
      .eco-val {
        display: flex;
        align-items: center;
        height: 1.75rem;
        font-size: 0.825rem;
        color: var(--text-primary);
      }
      .sold-val {
        font-weight: 600;
        color: var(--accent-success);
      }
      .item-footer {
        display: flex;
        justify-content: flex-end;
        align-items: center;
        padding-top: 0.5rem;
        border-top: 1px solid var(--border-subtle);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogManagePageComponent {
  private readonly manageService = inject(CatalogManageService);
  private readonly router = inject(Router);
  private readonly permissions = inject(PermissionsService);

  /** Route param `:courseId` bound via `withComponentInputBinding`. */
  readonly courseId = input.required<string>();

  readonly canEdit = computed(() => this.permissions.can('editCourseCatalog'));

  readonly catalog = this.manageService.catalogResource(() =>
    this.canEdit() ? this.courseId() : undefined,
  );
  // `.value()` throws while the resource is in error state (no previous data yet), so
  // it is only read once there is no error to read instead.
  readonly offers = computed(() =>
    this.catalog.error() ? [] : (this.catalog.value()?.map(mapOffer) ?? []),
  );

  /** Whole page renders the forbidden state instead of its content when true. */
  readonly forbidden = computed(() => !this.canEdit() || isMarketForbidden(this.catalog.error()));

  readonly errorMessage = computed(() => {
    const error = this.catalog.error();
    if (!error || isMarketForbidden(error)) return undefined;
    return marketErrorMessage(error, 'No pudimos cargar el catálogo del curso.');
  });

  readonly itemTypeLabel = describeItemType;

  readonly categoryTabs: GenericTabItem[] = [
    { id: 'all', label: 'Todas', icon: 'chest' },
    { id: 'SHIELD', label: 'Escudos', icon: 'fire' },
    { id: 'BOOST_XP', label: 'Potenciadores de XP', icon: 'star' },
    { id: 'BOOST_COINS', label: 'Potenciadores de monedas', icon: 'coin' },
    { id: 'LIFE', label: 'Vidas extra', icon: 'heart' },
  ];
  readonly selectedCategory = signal<string>('all');

  readonly searchQuery = signal<string>('');
  readonly statusFilter = signal<StatusFilter>('ALL');

  readonly activeOffersCount = computed(() => this.offers().filter(o => o.active).length);

  readonly totalUnitsSold = computed(() =>
    this.offers().reduce((sum, offer) => sum + (offer.unitsSold || 0), 0),
  );

  readonly filteredByCategoryOffers = computed(() => {
    const cat = this.selectedCategory();
    if (cat === 'all') {
      return this.offers();
    }
    return this.offers().filter(offer => offer.itemType === cat);
  });

  readonly displayedOffers = computed(() => {
    let items = this.filteredByCategoryOffers();

    const status = this.statusFilter();
    if (status === 'ACTIVE') {
      items = items.filter(o => o.active);
    } else if (status === 'INACTIVE') {
      items = items.filter(o => !o.active);
    }

    // Search only visible fields: templateId is an internal detail, not shown in the UI.
    const query = this.searchQuery().trim().toLowerCase();
    if (query) {
      items = items.filter(
        o =>
          o.customName.toLowerCase().includes(query) ||
          (o.customDescription?.toLowerCase().includes(query) ?? false),
      );
    }

    return items;
  });

  goToPublish(): void {
    void this.router.navigate(['/marketplace/manage', this.courseId(), 'publish']);
  }

  editOffer(offerId: number): void {
    void this.router.navigate(['/marketplace/manage', this.courseId(), 'edit', offerId]);
  }

  countByStatus(status: 'ACTIVE' | 'INACTIVE'): number {
    const items = this.filteredByCategoryOffers();
    return items.filter(o => (status === 'ACTIVE' ? o.active : !o.active)).length;
  }

  getCardTone(itemType: ItemType): ArcadeTone {
    switch (itemType) {
      case 'SHIELD':
        return 'cyan';
      case 'BOOST_XP':
        return 'magenta';
      case 'BOOST_COINS':
        return 'gold';
      case 'LIFE':
        return 'green';
      default:
        return 'neutral';
    }
  }

  getItemIcon(itemType: ItemType): GenericIconName {
    switch (itemType) {
      case 'SHIELD':
        return 'lock';
      case 'BOOST_XP':
        return 'star';
      case 'BOOST_COINS':
        return 'coin';
      case 'LIFE':
        return 'heart';
      default:
        return 'chest';
    }
  }
}
