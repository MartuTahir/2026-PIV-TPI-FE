import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';

import {
  ArcadeTone,
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericCoinCounter,
  GenericEmptyState,
  GenericInput,
  GenericSpinner,
  GenericStat,
  GenericTabItem,
  GenericTabs,
} from '@2026-p4-fe/ui';

import { CatalogManageService, DEFAULT_COURSE_ID } from '../../data-access/catalog-manage.service';
import { CourseCatalogManageOffer, ItemType } from '../../data-access/catalog-manage.models';

type StatusFilter = 'ALL' | 'ACTIVE' | 'INACTIVE';

/**
 * Modern arcade-styled course catalog and marketplace management page.
 * Provides category tabs, quick statistics, status filtering, search,
 * and comprehensive cards for each course offer.
 */
@Component({
  selector: 'app-catalog-page',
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
  ],
  template: `
    <section class="marketplace-dashboard">
      <!-- Header with action -->
      <header class="dashboard-header">
        <div class="header-titles">
          <div class="header-badge-row">
            <span class="arcade-tag">MARKETPLACE & STOREFRONT</span>
            <span class="course-pill">Course: {{ courseId }}</span>
          </div>
          <h2>Item Catalog Management</h2>
          <p class="subtitle">
            Configure power-ups, consumables, and boosters available to enrolled students.
          </p>
        </div>
        <div class="header-actions">
          <generic-button variant="green" (click)="goToPublish()">
            + Publish New Offer
          </generic-button>
        </div>
      </header>

      <!-- Stats Overview -->
      <div class="stats-row">
        <generic-stat
          label="Total Offers"
          [value]="offers().length"
          hint="Items in catalog"
          tone="cyan"
          icon="scroll"
        />
        <generic-stat
          label="Active in Store"
          [value]="activeOffersCount()"
          hint="Visible to students"
          tone="green"
          icon="check"
        />
        <generic-stat
          label="Total Units Sold"
          [value]="totalUnitsSold()"
          hint="Purchases completed"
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
            placeholder="Search items by name or description..."
            [value]="searchQuery()"
            (valueChange)="searchQuery.set($event)"
          />
        </div>

        <div class="status-pills">
          <button
            type="button"
            class="filter-pill"
            [class.active]="statusFilter() === 'ALL'"
            (click)="statusFilter.set('ALL')"
          >
            All ({{ filteredByCategoryOffers().length }})
          </button>
          <button
            type="button"
            class="filter-pill"
            [class.active]="statusFilter() === 'ACTIVE'"
            (click)="statusFilter.set('ACTIVE')"
          >
            Active ({{ countByStatus('ACTIVE') }})
          </button>
          <button
            type="button"
            class="filter-pill"
            [class.active]="statusFilter() === 'INACTIVE'"
            (click)="statusFilter.set('INACTIVE')"
          >
            Inactive ({{ countByStatus('INACTIVE') }})
          </button>
        </div>
      </div>

      <!-- Content Area -->
      @if (isLoading()) {
        <div class="loading-box">
          <generic-spinner label="Loading marketplace offers..." />
        </div>
      } @else if (errorMessage(); as message) {
        <generic-callout tone="red" title="Could not load catalog">
          <p>{{ message }}</p>
          <generic-button variant="ghost" size="sm" (click)="loadCatalog()">Retry</generic-button>
        </generic-callout>
      } @else if (displayedOffers().length === 0) {
        <generic-empty-state
          title="No items found"
          description="No catalog items match your category and search filters."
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
                    <span class="item-icon">{{ getItemIcon(offer.itemType) }}</span>
                  </div>
                  <div class="item-header-tags">
                    <generic-badge
                      [tone]="getCardTone(offer.itemType)"
                      appearance="solid"
                      size="sm"
                    >
                      {{ offer.itemType }}
                    </generic-badge>
                    <generic-badge
                      [tone]="offer.active ? 'green' : 'red'"
                      appearance="outline"
                      size="sm"
                    >
                      {{ offer.active ? 'Active' : 'Inactive' }}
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
                    {{ offer.customDescription || 'No description provided.' }}
                  </p>
                </div>

                <!-- Effect Summary Pill -->
                @if (getEffectSummary(offer); as summary) {
                  <div class="effect-chip" [attr.data-type]="offer.itemType">
                    <span class="chip-icon">✨</span>
                    <span class="chip-text">{{ summary }}</span>
                  </div>
                }

                <!-- Price & Stock Stats Panel -->
                <div class="item-economics-panel">
                  <div class="eco-col">
                    <span class="eco-label">Price</span>
                    <generic-coin-counter [count]="offer.coinPrice" size="sm" />
                  </div>
                  <div class="eco-col">
                    <span class="eco-label">Stock</span>
                    <span class="eco-val">
                      @if (offer.totalStock) {
                        <strong>{{ offer.availableStock }}</strong>
                        / {{ offer.totalStock }}
                      } @else {
                        <span class="unlimited-tag">Unlimited</span>
                      }
                    </span>
                  </div>
                  <div class="eco-col">
                    <span class="eco-label">Sold</span>
                    <span class="eco-val sold-val">{{ offer.unitsSold }}</span>
                  </div>
                </div>

                <!-- Card Footer Action -->
                <div class="item-footer">
                  <generic-button variant="cyan" size="sm" (click)="editOffer(offer.id)">
                    Edit Offer
                  </generic-button>
                </div>
              </div>
            </generic-card>
          }
        </div>
      }
    </section>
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
      .header-badge-row {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        margin-bottom: 0.35rem;
      }
      .arcade-tag {
        font-size: 0.7rem;
        font-weight: 700;
        letter-spacing: 0.05em;
        background: color-mix(in srgb, var(--accent-secondary) 15%, transparent);
        color: var(--accent-secondary);
        padding: 0.15rem 0.4rem;
        border-radius: 2px;
      }
      .course-pill {
        font-size: 0.75rem;
        font-weight: 600;
        background: var(--bg-surface-alt);
        color: var(--text-muted);
        padding: 0.15rem 0.5rem;
        border-radius: 9999px;
        border: 1px solid var(--border-subtle);
      }
      .header-titles h2 {
        margin: 0;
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
        background: var(--bg-surface-alt);
        border: 1px solid var(--border-subtle);
        padding: 0.25rem;
        border-radius: 4px;
      }
      .filter-pill {
        background: transparent;
        border: none;
        padding: 0.35rem 0.75rem;
        font-size: 0.8rem;
        font-weight: 700;
        font-family: var(--font-arcade);
        color: var(--text-muted);
        border-radius: 2px;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .filter-pill:hover {
        color: var(--text-primary);
      }
      .filter-pill.active {
        background: var(--bg-surface);
        color: var(--accent-secondary);
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.15);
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
        font-size: 1.5rem;
      }
      .item-header-tags {
        display: flex;
        gap: 0.35rem;
      }
      .item-main-info {
        flex: 1;
      }
      .item-title {
        margin: 0 0 0.35rem;
        font-size: 1.05rem;
        font-weight: 700;
        color: var(--text-primary);
        line-height: 1.3;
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
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
      .effect-chip {
        display: flex;
        align-items: center;
        gap: 0.4rem;
        background: color-mix(in srgb, var(--accent-secondary) 10%, transparent);
        border: 1px solid var(--border-subtle);
        padding: 0.4rem 0.6rem;
        border-radius: 4px;
        font-size: 0.775rem;
        font-weight: 600;
        color: var(--accent-secondary);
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
        font-size: 0.825rem;
        color: var(--text-primary);
      }
      .sold-val {
        font-weight: 600;
        color: var(--accent-success);
      }
      .unlimited-tag {
        color: var(--accent-secondary);
        font-weight: 600;
        font-size: 0.8rem;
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
export class CatalogPageComponent implements OnInit {
  private readonly manageService = inject(CatalogManageService);
  private readonly router = inject(Router);

  readonly courseId = DEFAULT_COURSE_ID;
  readonly offers = signal<CourseCatalogManageOffer[]>([]);
  readonly isLoading = signal(true);
  readonly errorMessage = signal<string | undefined>(undefined);

  readonly categoryTabs: GenericTabItem[] = [
    { id: 'all', label: 'All Items', icon: 'chest' },
    { id: 'SHIELD', label: 'Shields', icon: 'fire' },
    { id: 'BOOST_XP', label: 'XP Boosts', icon: 'star' },
    { id: 'BOOST_COINS', label: 'Coin Boosts', icon: 'coin' },
    { id: 'LIFE', label: 'Extra Lives', icon: 'heart' },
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

    // Status filter
    const status = this.statusFilter();
    if (status === 'ACTIVE') {
      items = items.filter(o => o.active);
    } else if (status === 'INACTIVE') {
      items = items.filter(o => !o.active);
    }

    // Search query filter
    const query = this.searchQuery().trim().toLowerCase();
    if (query) {
      items = items.filter(
        o =>
          o.customName.toLowerCase().includes(query) ||
          (o.customDescription?.toLowerCase().includes(query) ?? false) ||
          o.templateId.toLowerCase().includes(query),
      );
    }

    return items;
  });

  ngOnInit(): void {
    this.loadCatalog();
  }

  loadCatalog(): void {
    this.isLoading.set(true);
    this.errorMessage.set(undefined);

    this.manageService.getCatalog(this.courseId).subscribe({
      next: data => {
        this.offers.set(data);
        this.isLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessage.set(
          error.status
            ? `Failed to load catalog (${error.status}: ${error.statusText || 'Error'})`
            : 'Failed to connect to marketplace service. Check backend.',
        );
        this.isLoading.set(false);
      },
    });
  }

  goToPublish(): void {
    void this.router.navigate(['/marketplace/manage/publish']);
  }

  editOffer(offerId: number): void {
    void this.router.navigate(['/marketplace/manage/edit', offerId]);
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

  getItemIcon(itemType: ItemType): string {
    switch (itemType) {
      case 'SHIELD':
        return '🛡️';
      case 'BOOST_XP':
        return '⚡';
      case 'BOOST_COINS':
        return '🪙';
      case 'LIFE':
        return '❤️';
      default:
        return '📦';
    }
  }

  getEffectSummary(offer: CourseCatalogManageOffer): string {
    const config = offer.configuration;
    switch (config.itemType) {
      case 'SHIELD':
        return `Absorbs up to ${config.charges} test failure(s)`;
      case 'BOOST_XP': {
        const mode =
          config.boostMode === 'TTL'
            ? `${config.durationMinutes ?? 60} min`
            : `${config.attempts ?? 3} attempts`;
        return `XP multiplier x${config.multiplier} (${mode})`;
      }
      case 'BOOST_COINS': {
        const mode =
          config.boostMode === 'TTL'
            ? `${config.durationMinutes ?? 60} min`
            : `${config.attempts ?? 3} attempts`;
        return `Coin multiplier x${config.multiplier} (${mode})`;
      }
      case 'LIFE':
        return `Restores +${config.livesGranted} extra course life/lives`;
      default:
        return '';
    }
  }
}
