import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericInput,
  GenericSpinner,
  GenericStat,
  GenericTabItem,
  GenericTabs,
} from '@2026-p4-fe/ui';

import { PermissionsService } from '../../../../core/services/permissions.service';
import { ManageForbiddenStateComponent } from '../../ui/manage-forbidden-state';
import { CatalogManageService, mapOffer } from '../../data-access/catalog-manage.service';
import { toProfessorCardOffer } from '../../ui/offer-card/professor-offer-card.mapper';
import { OfferCardComponent } from '../../ui/offer-card/offer-card.component';
import { isMarketForbidden, marketErrorMessage } from '../../data-access/market-api-error';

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
    GenericBadge,
    GenericStat,
    GenericInput,
    ManageForbiddenStateComponent,
    OfferCardComponent,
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
              <app-offer-card
                role="professor"
                [offer]="cardOffer(offer)"
                [administration]="offer"
                (edit)="editOffer($event)"
              />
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

  readonly cardOffer = toProfessorCardOffer;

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
}
