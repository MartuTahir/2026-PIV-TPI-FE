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
  GenericButtonStyle,
  GenericCallout,
  GenericEmptyState,
  GenericIcon,
  GenericItemIcon,
  GenericPagination,
  GenericSearchField,
  GenericFilterChipOption,
  GenericSelect,
  GenericSelectOption,
  GenericSkeleton,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { PermissionsService } from '../../../../core/services/permissions.service';
import { ToastService } from '../../../../core/services/toast.service';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import {
  persistViewMode,
  readPersistedViewMode,
} from '../../../../core/utils/persisted-view-mode.util';
import { ManageForbiddenStateComponent } from '../../ui/manage-forbidden-state';
import { CourseClosedNoticeComponent } from '../../ui/course-closed-notice';
import { searchable } from '../../data-access/catalog-search';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { CatalogManageService, mapOffer } from '../../data-access/catalog-manage.service';
import { togglePayload } from '../../data-access/catalog-manage-update';
import { CourseCatalogManageOffer } from '../../data-access/catalog-manage.models';
import { CatalogOfferComponent } from '../../ui/catalog-offer/catalog-offer.component';
import { toCatalogOfferView } from '../../ui/catalog-offer/catalog-offer-view';
import { isMarketForbidden, marketErrorMessage } from '../../data-access/market-api-error';
import { OfferPublicationState, publicationState } from '../../data-access/offer-publication';
import { AnnouncePaginationDirective } from '../../../../core/a11y/pagination-announcer.directive';
import { ManageMarketFilterComponent } from '../../ui/manage-market-filter/manage-market-filter.component';
import { ManageMarketFrameComponent } from '../../ui/manage-market-frame/manage-market-frame.component';
import { ManageMarketNavComponent } from '../manage-market-nav/manage-market-nav.component';

import { injectManageMarketLink } from '../../data-access/manage-market-link';

const CLOCK_TICK_MS = 30_000;
const PAGE_SIZE = 8;
const VIEW_KEY = 'tpi.view.marketplace.store';

const NO_PAGE_SIZE_CHOICES: number[] = [];

const CATEGORY_IDS = ['all', 'SHIELD', 'BOOST_XP', 'BOOST_COINS', 'LIFE'] as const;

/** Status filter values: `ALL` or a publication state. */
const STATUS_VALUES = ['ALL', 'ACTIVE', 'INACTIVE', 'EXPIRED'] as const;

/** Orders of the store, as in the prototype; `recent` (newest first) is the default. */
const SORT_VALUES = ['recent', 'sold', 'priceAsc', 'priceDesc', 'name'] as const;
export type CatalogManageSort = (typeof SORT_VALUES)[number];

function isSort(value: string): value is CatalogManageSort {
  return (SORT_VALUES as readonly string[]).includes(value);
}

/**
 * Tienda section of the professor market: the market header, type and status filters in the side
 * column (each option with its count), and a toolbar with search, result count, order, view and
 * "Publicar ítem" over the offers as cards or rows, eight per page. Each offer can be paused or
 * activated right from its card. The catalog totals live in Análisis. `courseId` is bound from the route
 * (see `marketplace.routes.ts`). A read-only professor or an archived cohort
 * gets the same catalog without publishing, editing or toggling.
 */
@Component({
  selector: 'app-catalog-manage-page',
  standalone: true,
  imports: [
    AnnouncePaginationDirective,
    ErrorStateComponent,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericEmptyState,
    GenericIcon,
    GenericItemIcon,
    GenericPagination,
    GenericSearchField,
    GenericSelect,
    GenericSkeleton,
    GenericViewToggle,
    RouterLink,
    TPipe,
    CatalogOfferComponent,
    CourseClosedNoticeComponent,
    ManageForbiddenStateComponent,
    ManageMarketFilterComponent,
    ManageMarketFrameComponent,
    ManageMarketNavComponent,
  ],
  template: `
    @if (forbidden()) {
      <app-manage-forbidden-state />
    } @else {
      <section class="page">
        <app-manage-market-nav [courseId]="courseId()" section="store" />

        @if (courseClosed()) {
          <app-course-closed-notice audience="professor" />
        } @else if (professorReadOnly()) {
          <generic-callout tone="info" [live]="false">
            <p>{{ 'marketplace.manage.readOnlySubtitle' | t }}</p>
          </generic-callout>
        }

        @if (loadingFirstTime()) {
          <div aria-busy="true">
            <div class="offers" aria-hidden="true" [attr.data-view]="view()">
              @for (placeholder of loadingPlaceholders; track placeholder) {
                @if (view() === 'list') {
                  <generic-skeleton variant="text" [lines]="2" />
                } @else {
                  <generic-skeleton variant="card" />
                }
              }
            </div>
          </div>
          <p class="tpi-sr-only" role="status">{{ 'marketplace.manage.loadingOffers' | t }}</p>
        } @else if (errorMessage(); as message) {
          <app-error-state
            [title]="'marketplace.manage.loadFailedTitle' | t"
            [description]="message"
            [retryLabel]="'marketplace.manage.retry' | t"
            (retry)="catalog.reload()"
          />
        } @else if (offers().length === 0) {
          <generic-empty-state
            [title]="'marketplace.manage.emptyTitle' | t"
            [description]="'marketplace.manage.emptyDescription' | t"
          >
            <generic-item-icon icon kind="chest" [size]="56" />
            @if (!readOnly()) {
              <a action genericButton variant="primary" size="sm" [routerLink]="publishLink()">
                {{ 'marketplace.manage.publishFirst' | t }}
              </a>
            }
          </generic-empty-state>
        } @else {
          <app-manage-market-frame
            [filtersLabel]="'marketplace.professor.nav.filters' | t"
            [resultsLabel]="'marketplace.professor.nav.results' | t"
            [activeFilters]="activeFiltersCount()"
            (filtersCleared)="clearPanelFilters()"
          >
            <generic-search-field
              search
              [label]="'marketplace.manage.searchLabel' | t"
              [clearLabel]="'marketplace.manage.clearSearch' | t"
              [placeholder]="'marketplace.manage.searchPlaceholder' | t"
              [(value)]="searchQuery"
            />

            <ng-container filters>
              <app-manage-market-filter
                [label]="'marketplace.professor.store.typeLabel' | t"
                [options]="typeOptions()"
                [value]="selectedCategory()"
                (valueChange)="selectedCategory.set($event)"
              />
              <app-manage-market-filter
                [label]="'marketplace.professor.store.statusLabel' | t"
                [options]="statusOptions()"
                [value]="statusFilter()"
                (valueChange)="statusFilter.set($event)"
              />
            </ng-container>

            <ng-container toolbar>
              <p class="count" role="status">{{ resultsStatus() }}</p>
              <generic-select
                class="sort"
                [ariaLabel]="'marketplace.professor.store.sortLabel' | t"
                [options]="sortOptions()"
                [value]="sort()"
                (valueChange)="onSortChange($event)"
              />
              <generic-view-toggle
                class="view-toggle"
                size="control"
                [groupLabel]="'marketplace.manage.viewLabel' | t"
                [cardsLabel]="'marketplace.catalog.store.viewCards' | t"
                [cardsTitle]="'marketplace.catalog.store.viewCardsTitle' | t"
                [listLabel]="'marketplace.catalog.store.viewList' | t"
                [listTitle]="'marketplace.catalog.store.viewListTitle' | t"
                [mode]="view()"
                (modeChange)="onViewChange($event)"
              />
              @if (!readOnly()) {
                <a genericButton variant="primary" [routerLink]="publishLink()">
                  <generic-icon name="plus" [size]="18" />
                  {{ 'marketplace.professor.store.publish' | t }}
                </a>
              }
            </ng-container>

            @if (displayedOffers().length === 0) {
              <generic-empty-state
                [title]="'marketplace.manage.noMatch' | t"
                [description]="'marketplace.professor.store.noMatchHint' | t"
              >
                <generic-button action variant="ghost" size="sm" (click)="clearFilters()">
                  {{ 'common.actions.clearFilters' | t }}
                </generic-button>
              </generic-empty-state>
            } @else {
              <div class="offers" role="list" [attr.data-view]="view()">
                @for (offer of pageOffers(); track offer.id) {
                  <app-catalog-offer
                    role="listitem"
                    [offer]="offer"
                    [view]="view()"
                    [readOnly]="readOnly()"
                    [busy]="toggling().has(offer.id)"
                    (toggleActive)="toggleOffer($event)"
                    (edit)="editOffer($event)"
                  />
                }
              </div>
            }

            @if (displayedOffers().length > pageSize) {
              <div class="pager">
                <generic-pagination
                  appAnnouncePagination
                  [noun]="'marketplace.manage.noun' | t"
                  [total]="displayedOffers().length"
                  [pageSize]="pageSize"
                  [pageSizeOptions]="noPageSizeChoices"
                  [page]="page()"
                  [showingLabel]="'common.pagination.showing' | t"
                  [ofLabel]="'common.pagination.of' | t"
                  [navLabel]="'common.pagination.nav' | t"
                  [previousLabel]="'common.pagination.previous' | t"
                  [nextLabel]="'common.pagination.next' | t"
                  [pageLabel]="'common.pagination.page' | t"
                  [pageSizeLabel]="'common.pagination.pageSize' | t"
                  (pageChange)="requestedPage.set($event)"
                />
              </div>
            }
          </app-manage-market-frame>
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
  protected readonly link = injectManageMarketLink();

  readonly courseId = input.required<string>();

  /** Courses archived the course: the catalog stays visible but is read-only. */
  readonly courseClosed = this.context.courseClosed(() => this.courseId());

  /** Fails closed: nothing can be changed until the cohort context says so. */
  private readonly canMutate = this.context.canMutate(() => this.courseId());

  /** The professor holds read-only access to this cohort. */
  protected readonly professorReadOnly = this.context.professorReadOnly(() => this.courseId());

  /**
   * Nobody publishes, edits or toggles here: an archived cohort, a read-only
   * professor, or a cohort context that has not resolved (yet).
   */
  readonly readOnly = computed(() => !this.canMutate());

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

  /** Type filter, each option with how many offers of that type the catalog holds. */
  readonly typeOptions = computed((): GenericFilterChipOption[] => {
    this.i18n.lang();
    return CATEGORY_IDS.map(value => ({
      value,
      label: this.i18n.t(`marketplace.professor.store.type.${value}`),
      count:
        value === 'all'
          ? this.offers().length
          : this.offers().filter(offer => offer.itemType === value).length,
    }));
  });

  readonly sortOptions = computed((): GenericSelectOption[] => {
    this.i18n.lang();
    return SORT_VALUES.map(value => ({
      value,
      label: this.i18n.t(`marketplace.professor.store.sort.${value}`),
    }));
  });
  readonly noPageSizeChoices = NO_PAGE_SIZE_CHOICES;
  readonly pageSize = PAGE_SIZE;

  /** One skeleton per offer of the first page, shaped like the view, while the catalog loads. */
  protected readonly loadingPlaceholders = Array.from({ length: PAGE_SIZE }, (_, index) => index);

  readonly selectedCategory = signal<string>('all');
  readonly searchQuery = signal<string>('');
  /** `ALL` or a publication state; a plain string because the segmented control binds one. */
  readonly statusFilter = signal<string>('ALL');
  /** Cards by default; the choice is remembered for the next visit. */
  readonly view = signal<ViewMode>(readPersistedViewMode(VIEW_KEY, 'cards'));
  readonly sort = signal<CatalogManageSort>('recent');

  readonly hasFilters = computed(
    () =>
      this.selectedCategory() !== 'all' ||
      this.statusFilter() !== 'ALL' ||
      this.searchQuery().trim() !== '',
  );

  /** How many filters of the filters popover (not the search) are away from "all". */
  readonly activeFiltersCount = computed(
    () => Number(this.selectedCategory() !== 'all') + Number(this.statusFilter() !== 'ALL'),
  );

  readonly publishLink = computed(() => this.link(this.courseId(), 'publish'));

  /** Expired offers keep `active = true` in tpi-market, so they are not counted as active. */
  readonly activeOffersCount = computed(
    () => this.offers().filter(o => this.stateOf(o) === 'ACTIVE').length,
  );

  private readonly offersOfCategory = computed(() => {
    const category = this.selectedCategory();
    return category === 'all'
      ? this.offers()
      : this.offers().filter(offer => offer.itemType === category);
  });

  /** Status filter with how many offers of the chosen type each one holds. */
  readonly statusOptions = computed<GenericFilterChipOption[]>(() => {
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
    return this.offersOfCategory()
      .filter(
        offer =>
          (status === 'ALL' || this.stateOf(offer) === status) &&
          (!query ||
            [offer.customName, offer.customDescription, offer.effectSummary].some(field =>
              searchable(field).includes(query),
            )),
      )
      .sort(this.comparator());
  });

  /** Page the user asked for; the first one again whenever a filter, the search or the order changes. */
  readonly requestedPage = linkedSignal({
    source: () =>
      `${this.selectedCategory()}|${this.statusFilter()}|${this.searchQuery()}|${this.sort()}`,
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
    void this.router.navigate(this.link(this.courseId(), 'publish'));
  }

  onViewChange(mode: ViewMode): void {
    this.view.set(mode);
    persistViewMode(VIEW_KEY, mode);
  }

  onSortChange(value: string): void {
    if (isSort(value)) {
      this.sort.set(value);
    }
  }

  editOffer(offerId: number): void {
    if (this.readOnly()) {
      return;
    }
    void this.router.navigate(this.link(this.courseId(), 'edit', offerId));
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
    this.clearPanelFilters();
    this.searchQuery.set('');
  }

  /** Resets the filters of the popover and leaves the search as it is. */
  clearPanelFilters(): void {
    this.selectedCategory.set('all');
    this.statusFilter.set('ALL');
  }

  /** Order of the list; ties keep the newest offer first. */
  private comparator(): (a: CourseCatalogManageOffer, b: CourseCatalogManageOffer) => number {
    const newest = (a: CourseCatalogManageOffer, b: CourseCatalogManageOffer): number =>
      b.id - a.id;
    switch (this.sort()) {
      case 'sold':
        return (a, b) => (b.unitsSold || 0) - (a.unitsSold || 0) || newest(a, b);
      case 'priceAsc':
        return (a, b) => a.coinPrice - b.coinPrice || newest(a, b);
      case 'priceDesc':
        return (a, b) => b.coinPrice - a.coinPrice || newest(a, b);
      case 'name':
        return (a, b) =>
          (a.customName ?? '').localeCompare(b.customName ?? '', this.i18n.locale()) ||
          newest(a, b);
      default:
        return newest;
    }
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
