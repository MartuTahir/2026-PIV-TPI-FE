import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import {
  GenericButton,
  GenericCard,
  GenericCheckbox,
  GenericEmptyState,
  GenericPagination,
  GenericRadioGroup,
  GenericRadioOption,
  GenericSearchField,
  GenericDropdown,
  GenericMenuItem,
  GenericViewToggle,
  ViewMode,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

import {
  PREVIEW_COURSES,
  PREVIEW_STORE_OFFERS,
  PreviewOfferType,
  PreviewStoreOffer,
} from '../../data-access/market-preview.models';
import { CatalogOfferView, TYPE_TONES } from '../../ui/catalog-offer/catalog-offer-view';
import { MarketPreviewOfferCardComponent } from '../../ui/market-preview-offer-card/market-preview-offer-card.component';
import { MarketPreviewHeaderComponent } from '../../ui/market-preview-header/market-preview-header.component';

const TYPES = ['ALL', 'SHIELD', 'BOOST_XP', 'BOOST_COINS', 'LIFE'] as const;
const SORTS = ['featured', 'priceAsc', 'priceDesc', 'name'] as const;
type Sort = (typeof SORTS)[number];

/**
 * Smallest box an offer needs in each view; the page fits as many as the results area holds.
 * Compact cards keep the name to one line and the effect to two, so every card has the same,
 * short height.
 */
const CARD_MIN = { width: 300, height: 188 };
const ROW_MIN_HEIGHT = 76;
const GAP = 12;
/** Height kept for the pager and its top margin under the last row. */
const PAGER_SPACE = 56;

/**
 * Development mock of the full course store: search and filters always in sight, and as many
 * offers per page as fit without scrolling. Mock data only; buying just spends the coins.
 */
@Component({
  selector: 'app-market-preview-store-page',
  imports: [
    GenericButton,
    GenericCard,
    GenericCheckbox,
    GenericEmptyState,
    GenericPagination,
    GenericRadioGroup,
    GenericSearchField,
    GenericDropdown,
    GenericViewToggle,
    MarketPreviewHeaderComponent,
    MarketPreviewOfferCardComponent,
    TPipe,
  ],
  template: `
    <div class="store">
      <app-market-preview-header [courseId]="courseId()" section="store" [balance]="balance()" />

      <div class="body">
        <aside class="filters" [attr.aria-label]="'marketplace.preview.store.filters' | t">
          <generic-radio-group
            name="store-type"
            [label]="'marketplace.preview.store.typeLabel' | t"
            [options]="typeOptions()"
            [value]="type()"
            (valueChange)="setType($event)"
          />
          <fieldset class="checks">
            <legend>{{ 'marketplace.preview.store.priceLabel' | t }}</legend>
            <generic-checkbox
              [label]="'marketplace.preview.store.affordable' | t"
              [description]="'marketplace.preview.store.affordableHint' | t: { n: balance() }"
              [checked]="affordable()"
              (checkedChange)="toggle(affordable, $event)"
            />
            <generic-checkbox
              [label]="'marketplace.preview.store.onSale' | t"
              [description]="'marketplace.preview.store.onSaleHint' | t"
              [checked]="onSale()"
              (checkedChange)="toggle(onSale, $event)"
            />
          </fieldset>
          <generic-button
            variant="ghost"
            size="sm"
            [disabled]="!hasFilters()"
            (click)="clearFilters()"
          >
            {{ 'marketplace.preview.store.clear' | t }}
          </generic-button>
        </aside>

        <section class="results" [attr.aria-label]="'marketplace.preview.store.resultsLabel' | t">
          <!-- Search and sort in their own card, apart from the offers. -->
          <generic-card class="toolbar-card" padding="sm">
            <div class="toolbar">
              <generic-search-field
                class="search"
                size="lg"
                [label]="'marketplace.preview.store.searchLabel' | t"
                [placeholder]="'marketplace.preview.store.searchPlaceholder' | t"
                [clearLabel]="'marketplace.preview.store.clearSearch' | t"
                [value]="query()"
                (valueChange)="setQuery($event)"
              />
              <p class="count" role="status">
                {{ 'marketplace.preview.store.results' | t: { n: shown().length } }}
              </p>
              <generic-dropdown
                [label]="sortTrigger()"
                [items]="sortItems()"
                align="right"
                (itemSelect)="setSort($event.id)"
              />
              <generic-view-toggle
                class="view-switch"
                [groupLabel]="'marketplace.preview.viewLabel' | t"
                [cardsLabel]="'marketplace.preview.store.viewCards' | t"
                [cardsTitle]="'marketplace.preview.store.viewCardsTitle' | t"
                [listLabel]="'marketplace.preview.store.viewList' | t"
                [listTitle]="'marketplace.preview.store.viewListTitle' | t"
                [mode]="view()"
                (modeChange)="setView($event)"
              />
            </div>
          </generic-card>
          <!-- Measured area: the offers that fit it, then the pager right below the last row. -->
          <div #resultsArea class="area">
            <div
              class="offers"
              role="list"
              [attr.data-view]="view()"
              [style.--cols]="layout().cols"
              [style.--rows]="layout().rows"
              [style.--row-height.px]="view() === 'cards' ? cardHeight : rowHeight"
            >
              @for (item of pageItems(); track item.offer.id) {
                <app-market-preview-offer-card
                  role="listitem"
                  [offer]="item.view"
                  [view]="view()"
                  [compact]="true"
                  [discount]="item.offer.discount"
                  [lack]="item.lack"
                  (buy)="buy(item.offer)"
                />
              } @empty {
                <generic-empty-state
                  class="empty"
                  [title]="'marketplace.preview.store.noResults' | t"
                  [description]="'marketplace.preview.store.noResultsHint' | t"
                />
              }
            </div>
            @if (shown().length > pageSize()) {
              <generic-pagination
                [page]="currentPage()"
                [pageSize]="pageSize()"
                [pageSizeOptions]="noPageSizeChoices"
                [total]="shown().length"
                [noun]="'marketplace.catalog.noun' | t"
                [showingLabel]="'common.pagination.showing' | t"
                [ofLabel]="'common.pagination.of' | t"
                [pageSizeLabel]="'common.pagination.pageSize' | t"
                [navLabel]="'common.pagination.nav' | t"
                [previousLabel]="'common.pagination.previous' | t"
                [nextLabel]="'common.pagination.next' | t"
                [pageLabel]="'common.pagination.page' | t"
                (pageChange)="page.set($event)"
              />
            } @else {
              <!-- Keeps the pager's room, so the cards keep their size when everything fits one page. -->
              <div class="pager-slot" aria-hidden="true"></div>
            }
          </div>
        </section>
      </div>
    </div>
  `,
  styleUrl: './market-preview-store-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarketPreviewStorePageComponent {
  private readonly i18n = inject(I18nPort);
  private readonly resultsArea = viewChild<ElementRef<HTMLElement>>('resultsArea');

  /** Route param: the course whose store this is. */
  readonly courseId = input<string>(PREVIEW_COURSES[0].id);

  protected readonly course = computed(
    () => PREVIEW_COURSES.find(course => course.id === this.courseId()) ?? PREVIEW_COURSES[0],
  );
  protected readonly spent = signal(0);
  protected readonly balance = computed(() => this.course().balance - this.spent());

  protected readonly query = signal('');
  protected readonly type = signal<string>('ALL');
  protected readonly affordable = signal(false);
  protected readonly onSale = signal(false);
  protected readonly sort = signal<Sort>('featured');
  protected readonly view = signal<ViewMode>('cards');
  protected readonly page = signal(0);
  protected readonly noPageSizeChoices: number[] = [];
  protected readonly cardHeight = CARD_MIN.height;
  protected readonly rowHeight = ROW_MIN_HEIGHT;

  /** Size of the results area, measured; it decides how many offers fit on a page. */
  private readonly area = signal({ width: 0, height: 0 });
  /** Phones stack everything and scroll, so the page size stops depending on the height. */
  private readonly narrow = signal(false);

  protected readonly layout = computed(() => {
    if (this.narrow()) return { cols: 1, rows: 8 };
    const { width } = this.area();
    const height = this.area().height - PAGER_SPACE;
    if (this.view() === 'list') {
      return { cols: 1, rows: Math.max(1, Math.floor((height + GAP) / (ROW_MIN_HEIGHT + GAP))) };
    }
    return {
      cols: Math.max(1, Math.floor((width + GAP) / (CARD_MIN.width + GAP))),
      rows: Math.max(1, Math.floor((height + GAP) / (CARD_MIN.height + GAP))),
    };
  });
  protected readonly pageSize = computed(() => this.layout().cols * this.layout().rows);

  protected readonly shown = computed(() => {
    const query = this.query().trim().toLowerCase();
    const list = PREVIEW_STORE_OFFERS.filter(
      offer =>
        (this.type() === 'ALL' || offer.type === this.type()) &&
        (!this.affordable() || offer.price <= this.balance()) &&
        (!this.onSale() || offer.discount !== undefined) &&
        (query === '' || `${offer.name} ${offer.effect}`.toLowerCase().includes(query)),
    );
    return this.sorted(list);
  });

  /** The page clamps when filters or a resize shrink the result count. */
  protected readonly currentPage = computed(() =>
    Math.min(this.page(), Math.max(0, Math.ceil(this.shown().length / this.pageSize()) - 1)),
  );

  protected readonly pageItems = computed(() => {
    this.i18n.lang();
    const size = this.pageSize();
    const start = this.currentPage() * size;
    return this.shown()
      .slice(start, start + size)
      .map(offer => ({
        offer,
        lack: Math.max(0, offer.price - this.balance()),
        view: this.toView(offer),
      }));
  });

  protected readonly typeOptions = computed((): GenericRadioOption[] => {
    this.i18n.lang();
    return TYPES.map(value => ({
      value,
      label: `${this.i18n.t(`marketplace.preview.store.types.${value}`)} (${
        value === 'ALL'
          ? PREVIEW_STORE_OFFERS.length
          : PREVIEW_STORE_OFFERS.filter(offer => offer.type === value).length
      })`,
    }));
  });

  protected readonly sortItems = computed((): GenericMenuItem[] => {
    this.i18n.lang();
    return SORTS.map(id => ({
      id,
      label: this.i18n.t(`marketplace.preview.store.sort.${id}`),
    }));
  });
  /** The trigger names the order in use, so the menu needs no label above it. */
  protected readonly sortTrigger = computed(() => {
    this.i18n.lang();
    return this.i18n.t('marketplace.preview.store.sortTrigger', {
      sort: this.i18n.t(`marketplace.preview.store.sort.${this.sort()}`),
    });
  });

  protected readonly hasFilters = computed(
    () => this.query() !== '' || this.type() !== 'ALL' || this.affordable() || this.onSale(),
  );

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const query = matchMedia('(width <= 900px), (height <= 600px)');
      this.narrow.set(query.matches);
      const onMedia = (event: MediaQueryListEvent): void => this.narrow.set(event.matches);
      query.addEventListener('change', onMedia);
      destroyRef.onDestroy(() => query.removeEventListener('change', onMedia));
      const element = this.resultsArea()?.nativeElement;
      if (!element) return;
      const observer = new ResizeObserver(([entry]) =>
        this.area.set({ width: entry.contentRect.width, height: entry.contentRect.height }),
      );
      observer.observe(element);
      destroyRef.onDestroy(() => observer.disconnect());
    });
    // Another course starts with its own coins.
    effect(() => {
      this.courseId();
      this.spent.set(0);
    });
  }

  protected setQuery(query: string): void {
    this.query.set(query);
    this.page.set(0);
  }

  protected setType(type: string | undefined): void {
    this.type.set(type ?? 'ALL');
    this.page.set(0);
  }

  protected setSort(sort: string): void {
    this.sort.set(sort as Sort);
    this.page.set(0);
  }

  protected setView(view: ViewMode): void {
    this.view.set(view);
    this.page.set(0);
  }

  protected toggle(filter: typeof this.onSale, checked: boolean): void {
    filter.set(checked);
    this.page.set(0);
  }

  protected clearFilters(): void {
    this.query.set('');
    this.type.set('ALL');
    this.affordable.set(false);
    this.onSale.set(false);
    this.page.set(0);
  }

  protected buy(offer: PreviewStoreOffer): void {
    if (offer.price <= this.balance()) this.spent.update(spent => spent + offer.price);
  }

  private sorted(list: PreviewStoreOffer[]): PreviewStoreOffer[] {
    switch (this.sort()) {
      case 'priceAsc':
        return list.sort((a, b) => a.price - b.price);
      case 'priceDesc':
        return list.sort((a, b) => b.price - a.price);
      case 'name':
        return list.sort((a, b) => a.name.localeCompare(b.name));
      case 'featured':
        // Deals first, then the catalog order.
        return list.sort((a, b) => Number(!!b.discount) - Number(!!a.discount));
    }
  }

  private toView(offer: PreviewStoreOffer): CatalogOfferView {
    const stock = {
      text:
        offer.stock === null
          ? ''
          : this.i18n.t('marketplace.preview.store.stockLeft', { n: offer.stock }),
      urgent: offer.stock !== null && offer.stock <= 3,
    };
    return {
      id: offer.id,
      name: offer.name,
      typeLabel: this.typeLabel(offer.type),
      effect: offer.effect,
      price: offer.price,
      tone: TYPE_TONES[offer.type],
      kind: offer.kind,
      tier: 1,
      state: 'ACTIVE',
      statusLabel: '',
      paused: false,
      stock,
      sold: '',
      publicationExpiry: null,
      facts: [stock],
    };
  }

  private typeLabel(type: PreviewOfferType): string {
    return this.i18n.t(`marketplace.preview.types.${type}`);
  }
}
