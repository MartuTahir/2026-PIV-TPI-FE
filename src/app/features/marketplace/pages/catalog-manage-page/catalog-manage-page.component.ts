import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericInput,
  GenericSpinner,
  GenericIcon,
  GenericTabItem,
  GenericTabs,
} from '@2026-p4-fe/ui';

import { PermissionsService } from '../../../../core/services/permissions.service';
import { ManageForbiddenStateComponent } from '../../ui/manage-forbidden-state';
import { CourseClosedNoticeComponent } from '../../ui/course-closed-notice';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { CatalogManageService, mapOffer } from '../../data-access/catalog-manage.service';
import { CourseCatalogManageOffer } from '../../data-access/catalog-manage.models';
import { toProfessorCardOffer } from '../../ui/offer-card/professor-offer-card.mapper';
import { OfferCardComponent } from '../../ui/offer-card/offer-card.component';
import { isMarketForbidden, marketErrorMessage } from '../../data-access/market-api-error';
import { OfferPublicationState, publicationState } from '../../data-access/offer-publication';

type StatusFilter = 'ALL' | OfferPublicationState;

const CLOCK_TICK_MS = 30_000;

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
    GenericIcon,
    GenericInput,
    ManageForbiddenStateComponent,
    OfferCardComponent,
    CourseClosedNoticeComponent,
  ],
  template: `
    @if (forbidden()) {
      <app-manage-forbidden-state />
    } @else {
      <section class="marketplace-dashboard">
        <!-- Catalog identity -->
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
        </header>

        @if (courseClosed()) {
          <app-course-closed-notice audience="professor" />
        }

        <div class="catalog-summary-row">
          <dl class="catalog-summary" aria-label="Estadísticas del catálogo">
            <div class="summary-item summary-offers">
              <dt class="summary-label">Ofertas</dt>
              <dd class="summary-value">
                <generic-icon name="scroll" [size]="18" aria-hidden="true" />
                <strong class="summary-count">{{ offers().length }}</strong>
              </dd>
            </div>
            <div class="summary-item summary-active">
              <dt class="summary-label">Activas</dt>
              <dd class="summary-value">
                <generic-icon name="check" [size]="18" aria-hidden="true" />
                <strong class="summary-count">{{ activeOffersCount() }}</strong>
              </dd>
            </div>
            <div class="summary-item summary-sold">
              <dt class="summary-label">Unidades vendidas</dt>
              <dd class="summary-value">
                <generic-icon name="coin" [size]="18" aria-hidden="true" />
                <strong class="summary-count">{{ totalUnitsSold() }}</strong>
              </dd>
            </div>
          </dl>
          <generic-button
            class="publish-offer-action"
            variant="green"
            [disabled]="courseClosed()"
            (click)="goToPublish()"
          >
            + Publicar oferta
          </generic-button>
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
            <generic-button
              [variant]="statusFilter() === 'EXPIRED' ? 'cyan' : 'ghost'"
              size="sm"
              (click)="statusFilter.set('EXPIRED')"
            >
              Vencidas ({{ countByStatus('EXPIRED') }})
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
            @for (item of offerCards(); track item.id) {
              <app-offer-card
                variant="professor"
                [offer]="item.card"
                [administration]="item.administration"
                [courseClosed]="courseClosed()"
                (edit)="editOffer($event)"
              />
            }
          </div>
        }
      </section>
    }
  `,
  styleUrl: './catalog-manage-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogManagePageComponent {
  private readonly manageService = inject(CatalogManageService);
  private readonly router = inject(Router);
  private readonly permissions = inject(PermissionsService);

  /** Route param `:courseId` bound via `withComponentInputBinding`. */
  readonly courseId = input.required<string>();

  private readonly context = inject(CourseMarketContextService);

  /** Courses archived the course: the catalog stays visible but is read-only. */
  readonly courseClosed = this.context.courseClosed(() => this.courseId());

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

  /**
   * Clock the publication states are resolved against. It ticks so an offer
   * whose deadline passes while the page is open turns "Vencida" without a reload.
   */
  readonly now = signal(new Date());

  constructor() {
    const timer = setInterval(() => this.now.set(new Date()), CLOCK_TICK_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  private stateOf(offer: CourseCatalogManageOffer): OfferPublicationState {
    return publicationState(offer, this.now());
  }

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

  /** Expired offers keep `active = true` in tpi-market, so they are not counted as active. */
  readonly activeOffersCount = computed(
    () => this.offers().filter(o => this.stateOf(o) === 'ACTIVE').length,
  );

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
    if (status !== 'ALL') {
      items = items.filter(o => this.stateOf(o) === status);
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

  /** Card inputs built once per offer and clock tick, so the cards keep stable inputs. */
  readonly offerCards = computed(() =>
    this.displayedOffers().map(offer => ({
      id: offer.id,
      card: toProfessorCardOffer(offer),
      administration: { ...offer, publicationState: this.stateOf(offer) },
    })),
  );

  goToPublish(): void {
    if (this.courseClosed()) {
      return;
    }
    void this.router.navigate(['/marketplace/manage', this.courseId(), 'publish']);
  }

  editOffer(offerId: number): void {
    if (this.courseClosed()) {
      return;
    }
    void this.router.navigate(['/marketplace/manage', this.courseId(), 'edit', offerId]);
  }

  countByStatus(status: OfferPublicationState): number {
    return this.filteredByCategoryOffers().filter(o => this.stateOf(o) === status).length;
  }
}
