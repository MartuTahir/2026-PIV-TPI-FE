import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericEmptyState,
  GenericIcon,
  GenericItemIcon,
  GenericPagination,
  GenericSearchField,
  GenericSegmented,
  GenericSegmentedOption,
  GenericSkeleton,
  GenericTabItem,
  GenericTabs,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ToastService } from '../../../../core/services/toast.service';
import { ManageForbiddenStateComponent } from '../../ui/manage-forbidden-state';
import { CourseClosedNoticeComponent } from '../../ui/course-closed-notice';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { CatalogManageService, mapOffer } from '../../data-access/catalog-manage.service';
import { togglePayload } from '../../data-access/catalog-manage-update';
import { CourseCatalogManageOffer } from '../../data-access/catalog-manage.models';
import { CatalogOfferComponent } from '../../ui/catalog-offer/catalog-offer.component';
import { toCatalogOfferView } from '../../ui/catalog-offer/catalog-offer-view';
import { isMarketForbidden, marketErrorMessage } from '../../data-access/market-api-error';
import { OfferPublicationState, publicationState } from '../../data-access/offer-publication';

const CLOCK_TICK_MS = 30_000;
const PAGE_SIZE = 6;

const NO_PAGE_SIZE_CHOICES: number[] = [];

/** Lower-cased, trimmed and without accents, so "proteccion" finds "Protección". */
function searchable(text: string | undefined): string {
  return (text ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

const CATEGORY_IDS = ['all', 'SHIELD', 'BOOST_XP', 'BOOST_COINS', 'LIFE'] as const;

/** Status filter values: `ALL` or a publication state. */
const STATUS_VALUES = ['ALL', 'ACTIVE', 'INACTIVE', 'EXPIRED'] as const;

/**
 * Professor-facing catalog of one cohort: stats, type tabs, search and status
 * filters, and the offers as cards or rows, six per page. Each offer can be
 * paused or activated right from its card. `courseId` is bound from the route
 * (see `marketplace.routes.ts`). A read-only professor or an archived cohort
 * gets the same catalog without publishing, editing or toggling.
 */
@Component({
  selector: 'app-catalog-manage-page',
  standalone: true,
  imports: [
    RouterLink,
    GenericButton,
    GenericCallout,
    GenericEmptyState,
    GenericIcon,
    GenericItemIcon,
    GenericPagination,
    GenericSearchField,
    GenericSegmented,
    GenericSkeleton,
    GenericTabs,
    GenericViewToggle,
    TPipe,
    CatalogOfferComponent,
    CourseClosedNoticeComponent,
    ManageForbiddenStateComponent,
  ],
  template: `
    @if (forbidden()) {
      <app-manage-forbidden-state />
    } @else {
      <section class="catalog">
        <div class="head-block">
          <!-- ui-kit#104: GenericBackLink has no routerLink -->
          <a class="back" routerLink="/marketplace">
            <!-- ui-kit#103: no arrow-left icon -->
            <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="m12 19-7-7 7-7" />
              <path d="M19 12H5" />
            </svg>
            {{ 'marketplace.manage.backToShowcases' | t }}
          </a>

          <header class="page-head">
            <div class="head-text">
              <h1>{{ heading() }}</h1>
              <p class="subtitle">{{ subtitle() }}</p>
            </div>
            <div class="head-tools">
              <generic-button variant="secondary" (click)="goToGoals()">
                {{ 'marketplace.goals.manage.navButton' | t }}
              </generic-button>
              <generic-button variant="secondary" (click)="goToSales()">
                {{ 'salesSummary.open' | t }}
              </generic-button>
              @if (!readOnly()) {
                <generic-button variant="primary" (click)="goToPublish()">
                  <!-- ui-kit#103: no plus icon -->
                  <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M5 12h14" />
                    <path d="M12 5v14" />
                  </svg>
                  {{ 'marketplace.manage.publish' | t }}
                </generic-button>
              }
            </div>
          </header>
        </div>

        @if (courseClosed()) {
          <app-course-closed-notice audience="professor" />
        }

        @if (loadingFirstTime()) {
          <div aria-busy="true">
            <div class="loading-cards" aria-hidden="true">
              @for (placeholder of loadingPlaceholders; track placeholder) {
                <generic-skeleton variant="card" />
              }
            </div>
          </div>
          <p class="tpi-sr-only" role="status">{{ 'marketplace.manage.loadingOffers' | t }}</p>
        } @else if (errorMessage(); as message) {
          <generic-callout tone="danger" [title]="'marketplace.manage.loadFailedTitle' | t">
            <p>{{ message }}</p>
            <generic-button variant="ghost" size="sm" (click)="catalog.reload()">
              {{ 'marketplace.manage.retry' | t }}
            </generic-button>
          </generic-callout>
        } @else if (offers().length === 0) {
          <generic-empty-state
            [title]="'marketplace.manage.emptyTitle' | t"
            [description]="'marketplace.manage.emptyDescription' | t"
          >
            <generic-item-icon icon kind="chest" [size]="56" />
            @if (!readOnly()) {
              <generic-button action variant="secondary" size="sm" (click)="goToPublish()">
                <!-- ui-kit#103: no plus icon -->
                <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M5 12h14" />
                  <path d="M12 5v14" />
                </svg>
                {{ 'marketplace.manage.publishFirst' | t }}
              </generic-button>
            }
          </generic-empty-state>
        } @else {
          <!-- One kit stat strip with dividers, as in the mock: GenericStat frames each stat on its own. -->
          <dl class="stats tpi-stat-strip">
            <div>
              <dt class="tpi-k">
                <generic-icon name="bag" [size]="14" />
                {{ 'marketplace.manage.statOffers' | t }}
              </dt>
              <dd class="tpi-v tpi-num">{{ offers().length }}</dd>
            </div>
            <div>
              <dt class="tpi-k">
                <generic-icon name="check" [size]="14" />
                {{ 'marketplace.manage.statActive' | t }}
              </dt>
              <dd class="tpi-v tpi-num">{{ activeOffersCount() }}</dd>
            </div>
            <div>
              <dt class="tpi-k">
                <generic-icon name="users" [size]="14" />
                {{ 'marketplace.manage.statSold' | t }}
              </dt>
              <dd class="tpi-v tpi-num">{{ totalUnitsSold() }}</dd>
            </div>
            <div>
              <dt class="tpi-k">
                <generic-icon name="coin" [size]="14" />
                {{ 'marketplace.manage.statCoins' | t }}
              </dt>
              <dd class="tpi-v tpi-num tpi-coin">{{ coinsSpentLabel() }}</dd>
            </div>
          </dl>

          <generic-tabs [tabs]="categoryTabs()" [(activeId)]="selectedCategory" />

          <div class="tools">
            <generic-search-field
              class="search"
              [label]="'marketplace.manage.searchLabel' | t"
              [placeholder]="'marketplace.manage.searchPlaceholder' | t"
              [(value)]="searchQuery"
            />
            <generic-segmented
              [label]="'marketplace.manage.statusLabel' | t"
              [options]="statusOptions()"
              [(value)]="statusFilter"
            />
            <generic-view-toggle
              class="view-toggle"
              [groupLabel]="'marketplace.manage.viewLabel' | t"
              [(mode)]="view"
            />
          </div>

          <p class="results-status visually-hidden" aria-live="polite">{{ resultsStatus() }}</p>

          <div class="offers" [attr.data-view]="view()">
            @for (offer of pageOffers(); track offer.id) {
              <app-catalog-offer
                [offer]="offer"
                [view]="view()"
                [readOnly]="readOnly()"
                [busy]="toggling().has(offer.id)"
                (toggleActive)="toggleOffer($event)"
                (edit)="editOffer($event)"
              />
            } @empty {
              <generic-empty-state [title]="'marketplace.manage.noMatch' | t">
                <generic-button action variant="ghost" size="sm" (click)="clearFilters()">
                  {{ 'marketplace.manage.clear' | t }}
                </generic-button>
              </generic-empty-state>
            }
          </div>

          @if (displayedOffers().length > pageSize) {
            <generic-pagination
              [noun]="'marketplace.manage.noun' | t"
              [total]="displayedOffers().length"
              [pageSize]="pageSize"
              [pageSizeOptions]="noPageSizeChoices"
              [page]="page()"
              (pageChange)="requestedPage.set($event)"
            />
          }
        }
      </section>
    }
  `,
  styleUrl: './catalog-manage-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CatalogManagePageComponent {
  private readonly i18n = inject(I18nPort);
  private readonly manageService = inject(CatalogManageService);
  private readonly router = inject(Router);
  private readonly permissions = inject(PermissionsService);
  private readonly toast = inject(ToastService);
  private readonly context = inject(CourseMarketContextService);

  /** Route param `:courseId` bound via `withComponentInputBinding`. */
  readonly courseId = input.required<string>();

  /** Courses archived the course: the catalog stays visible but is read-only. */
  readonly courseClosed = this.context.courseClosed(() => this.courseId());

  /** Fails closed: nothing can be changed until the cohort context says so. */
  private readonly canMutate = this.context.canMutate(() => this.courseId());

  /** The professor holds read-only access to this cohort. */
  private readonly professorReadOnly = this.context.professorReadOnly(() => this.courseId());

  /**
   * Nobody publishes, edits or toggles here: an archived cohort, a read-only
   * professor, or a cohort context that has not resolved (yet).
   */
  readonly readOnly = computed(() => !this.canMutate());

  private readonly courseName = this.context.courseName(() => this.courseId());

  readonly heading = computed(() => {
    this.i18n.lang();
    return this.courseName() ?? this.i18n.t('marketplace.manage.heading');
  });

  readonly subtitle = computed(() => {
    this.i18n.lang();
    if (this.courseClosed()) {
      return this.i18n.t('marketplace.manage.closedSubtitle');
    }
    return this.i18n.t(
      this.professorReadOnly()
        ? 'marketplace.manage.readOnlySubtitle'
        : 'marketplace.manage.subtitle',
    );
  });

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

  /** Spinner only before the first answer: a reload keeps the page in place. */
  readonly loadingFirstTime = computed(() => this.catalog.isLoading() && !this.catalog.hasValue());

  readonly errorMessage = computed(() => {
    const error = this.catalog.error();
    if (!error || isMarketForbidden(error)) return undefined;
    this.i18n.lang();
    return marketErrorMessage(
      this.i18n,
      error,
      this.i18n.t('marketplace.manage.loadCatalogFallback'),
    );
  });

  /**
   * Clock the publication states are resolved against. It ticks so an offer
   * whose deadline passes while the page is open turns "Vencida" without a reload.
   */
  readonly now = signal(new Date());

  constructor() {
    // The reloaded catalog is what proves a toggle took effect: only then are its offers free again.
    effect(() => {
      if (!this.catalog.isLoading() && untracked(() => this.awaitingReload().size > 0)) {
        untracked(() => this.awaitingReload.set(new Set()));
      }
    });
    const timer = setInterval(() => this.now.set(new Date()), CLOCK_TICK_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  private stateOf(offer: CourseCatalogManageOffer): OfferPublicationState {
    return publicationState(offer, this.now());
  }

  readonly categoryTabs = computed((): GenericTabItem[] => {
    this.i18n.lang();
    return CATEGORY_IDS.map(id => ({
      id,
      label: this.i18n.t(`marketplace.manage.category.${id}`),
    }));
  });
  readonly noPageSizeChoices = NO_PAGE_SIZE_CHOICES;
  readonly pageSize = PAGE_SIZE;

  /** One card skeleton per offer of the first page while the catalog loads. */
  protected readonly loadingPlaceholders = Array.from({ length: PAGE_SIZE }, (_, index) => index);

  readonly selectedCategory = signal<string>('all');
  readonly searchQuery = signal<string>('');
  /** `ALL` or a publication state; a plain string because the segmented control binds one. */
  readonly statusFilter = signal<string>('ALL');
  readonly view = signal<ViewMode>('cards');

  /** Expired offers keep `active = true` in tpi-market, so they are not counted as active. */
  readonly activeOffersCount = computed(
    () => this.offers().filter(o => this.stateOf(o) === 'ACTIVE').length,
  );

  readonly totalUnitsSold = computed(() =>
    this.offers().reduce((sum, offer) => sum + (offer.unitsSold || 0), 0),
  );

  /**
   * Units sold at the offer's current price. An approximation: the backend does
   * not send revenue, and a price edited after some sales skews it.
   */
  readonly coinsSpent = computed(() =>
    this.offers().reduce((sum, offer) => sum + (offer.unitsSold || 0) * offer.coinPrice, 0),
  );

  readonly coinsSpentLabel = computed(() =>
    new Intl.NumberFormat(this.i18n.locale()).format(this.coinsSpent()),
  );

  private readonly offersOfCategory = computed(() => {
    const category = this.selectedCategory();
    return category === 'all'
      ? this.offers()
      : this.offers().filter(offer => offer.itemType === category);
  });

  /** Status filter with how many offers of the chosen type each one holds. */
  readonly statusOptions = computed<GenericSegmentedOption[]>(() => {
    this.i18n.lang();
    return STATUS_VALUES.map(value => ({
      value,
      label: this.i18n.t(`marketplace.manage.status.${value}`),
      count:
        value === 'ALL'
          ? this.offersOfCategory().length
          : this.offersOfCategory().filter(offer => this.stateOf(offer) === value).length,
    }));
  });

  readonly displayedOffers = computed(() => {
    const status = this.statusFilter();
    const query = searchable(this.searchQuery());
    return this.offersOfCategory().filter(
      offer =>
        (status === 'ALL' || this.stateOf(offer) === status) &&
        (!query ||
          [offer.customName, offer.customDescription, offer.effectSummary].some(field =>
            searchable(field).includes(query),
          )),
    );
  });

  /** Page the user asked for; the first one again whenever the type, the status or the search changes. */
  readonly requestedPage = linkedSignal({
    source: () => `${this.selectedCategory()}|${this.statusFilter()}|${this.searchQuery()}`,
    computation: () => 0,
  });

  /** The page shown: the requested one, pulled back when the list shrinks below it. */
  readonly page = computed(() => {
    const lastPage = Math.max(0, Math.ceil(this.displayedOffers().length / PAGE_SIZE) - 1);
    return Math.min(this.requestedPage(), lastPage);
  });

  readonly pageOffers = computed(() => {
    const start = this.page() * PAGE_SIZE;
    this.i18n.lang();
    return this.displayedOffers()
      .slice(start, start + PAGE_SIZE)
      .map(offer => toCatalogOfferView(this.i18n, offer, this.stateOf(offer)));
  });

  /** One polite line for assistive technology: how many offers the filters leave. */
  readonly resultsStatus = computed(() => {
    this.i18n.lang();
    const count = this.displayedOffers().length;
    if (count === 0) {
      return this.i18n.t('marketplace.manage.noMatch');
    }
    return count === 1
      ? this.i18n.t('marketplace.manage.countOne')
      : this.i18n.t('marketplace.manage.countMany', { count });
  });

  /** Offers whose pause/activate request is in flight. */
  private readonly inFlight = signal<ReadonlySet<number>>(new Set());

  /** Offers whose request succeeded but whose reloaded catalog has not arrived yet. */
  private readonly awaitingReload = signal<ReadonlySet<number>>(new Set());

  /** Offers that must not be toggled again: `offers()` may still hold their pre-change value. */
  readonly toggling = computed(() => new Set([...this.inFlight(), ...this.awaitingReload()]));

  goToPublish(): void {
    if (this.readOnly()) {
      return;
    }
    void this.router.navigate(['/marketplace/manage', this.courseId(), 'publish']);
  }

  goToGoals(): void {
    void this.router.navigate(['/marketplace/manage', this.courseId(), 'goals']);
  }

  goToSales(): void {
    void this.router.navigate(['/marketplace/manage', this.courseId(), 'sales']);
  }

  editOffer(offerId: number): void {
    if (this.readOnly()) {
      return;
    }
    void this.router.navigate(['/marketplace/manage', this.courseId(), 'edit', offerId]);
  }

  /** Pauses or activates an offer in place, then reloads the catalog and says what happened. */
  toggleOffer(offerId: number): void {
    const offer = this.offers().find(candidate => candidate.id === offerId);
    if (!offer || this.readOnly() || this.toggling().has(offerId)) {
      return;
    }
    const active = !offer.active;
    this.setToggling(offerId, true);
    this.manageService.update(this.courseId(), offerId, togglePayload(offer, active)).subscribe({
      next: () => {
        this.awaitingReload.update(current => new Set(current).add(offerId));
        this.setToggling(offerId, false);
        this.catalog.reload();
        if (active) {
          this.toast.success(
            this.i18n.t('marketplace.manage.backInStore', { name: offer.customName }),
          );
        } else {
          this.toast.info(
            this.i18n.t('marketplace.manage.removedFromStore', { name: offer.customName }),
          );
        }
      },
      error: (error: unknown) => {
        this.setToggling(offerId, false);
        this.toast.error(
          marketErrorMessage(this.i18n, error, this.i18n.t('marketplace.manage.toggleFallback')),
        );
      },
    });
  }

  clearFilters(): void {
    this.selectedCategory.set('all');
    this.statusFilter.set('ALL');
    this.searchQuery.set('');
  }

  private setToggling(offerId: number, inFlight: boolean): void {
    this.inFlight.update(current => {
      const next = new Set(current);
      if (inFlight) {
        next.add(offerId);
      } else {
        next.delete(offerId);
      }
      return next;
    });
  }
}
