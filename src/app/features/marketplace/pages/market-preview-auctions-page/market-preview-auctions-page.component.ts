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
  GenericCallout,
  GenericEmptyState,
  GenericIcon,
  GenericPagination,
  GenericRadioGroup,
  GenericRadioOption,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

import {
  PREVIEW_AUCTIONS,
  PREVIEW_COURSES,
  PREVIEW_ORDERS_RESERVED,
  PreviewAuction,
  PreviewAuctionMode,
} from '../../data-access/market-preview.models';
import { MarketPreviewAuctionCardComponent } from '../../ui/market-preview-auction-card/market-preview-auction-card.component';
import { MarketPreviewHeaderComponent } from '../../ui/market-preview-header/market-preview-header.component';

const MODES: readonly ('ALL' | PreviewAuctionMode)[] = [
  'ALL',
  'VISIBLE',
  'BLIND',
  'DUTCH',
  'UNITS',
];
const SCOPES = ['ALL', 'MINE'] as const;

/**
 * One row of large, detailed cards: as many columns as fit this width, each card as tall as the
 * area. Fewer auctions per page, more detail on each.
 */
const CARD_MIN_WIDTH = 340;
/** Same as the grid gap (--space-4). */
const GAP = 16;

/**
 * Development mock of the course auctions: filters on the left, vertical cards on the right,
 * as many per page as fit so nothing scrolls. Mock data only; bidding just moves the coins.
 */
@Component({
  selector: 'app-market-preview-auctions-page',
  imports: [
    GenericCallout,
    GenericEmptyState,
    GenericIcon,
    GenericPagination,
    GenericRadioGroup,
    MarketPreviewAuctionCardComponent,
    MarketPreviewHeaderComponent,
    TPipe,
  ],
  template: `
    <div class="auctions-page">
      <app-market-preview-header
        [courseId]="courseId()"
        section="auctions"
        [balance]="balance()"
        [reserved]="reserved()"
      />

      <div class="body">
        <aside class="filters" [attr.aria-label]="'marketplace.preview.store.filters' | t">
          <generic-radio-group
            name="auction-scope"
            [label]="'marketplace.preview.auctions.scopeLabel' | t"
            [options]="scopeOptions()"
            [value]="scope()"
            (valueChange)="setScope($event)"
          />
          <generic-radio-group
            name="auction-mode"
            [label]="'marketplace.preview.auctions.modeLabel' | t"
            [options]="modeOptions()"
            [value]="mode()"
            (valueChange)="setMode($event)"
          />
          <!-- A key rule of every auction: in plain sight, not as a footnote. -->
          <generic-callout tone="info" [title]="'marketplace.preview.auctions.reservedTitle' | t">
            {{ 'marketplace.preview.auctions.reservedNote' | t }}
          </generic-callout>
        </aside>

        <section class="results" aria-labelledby="auctions-count">
          <p id="auctions-count" class="tpi-sr-only" role="status">
            {{ 'marketplace.preview.auctions.results' | t: { n: shown().length } }}
          </p>
          <!-- Measured: the cards that fit, then the pager pinned to the foot. -->
          <div #area class="area">
            <div class="cards" role="list" [style.--cols]="pageSize()">
              @for (auction of pageAuctions(); track auction.id) {
                <app-market-preview-auction-card
                  role="listitem"
                  [auction]="auction"
                  [balance]="balance()"
                  (bid)="placeBid(auction, $event)"
                  (buy)="buyNow(auction)"
                />
              } @empty {
                <generic-empty-state
                  class="empty"
                  [title]="'marketplace.preview.auctions.noResults' | t"
                  [description]="'marketplace.preview.auctions.noResultsHint' | t"
                />
              }
            </div>
            @if (shown().length > pageSize()) {
              <generic-pagination
                [page]="currentPage()"
                [pageSize]="pageSize()"
                [pageSizeOptions]="noPageSizeChoices"
                [total]="shown().length"
                [noun]="'marketplace.preview.auctions.noun' | t"
                [showingLabel]="'common.pagination.showing' | t"
                [ofLabel]="'common.pagination.of' | t"
                [pageSizeLabel]="'common.pagination.pageSize' | t"
                [navLabel]="'common.pagination.nav' | t"
                [previousLabel]="'common.pagination.previous' | t"
                [nextLabel]="'common.pagination.next' | t"
                [pageLabel]="'common.pagination.page' | t"
                (pageChange)="page.set($event)"
              />
            }
          </div>
        </section>
      </div>
    </div>
  `,
  styleUrl: './market-preview-auctions-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarketPreviewAuctionsPageComponent {
  private readonly i18n = inject(I18nPort);
  private readonly areaRef = viewChild<ElementRef<HTMLElement>>('area');
  private readonly area = signal({ width: 0, height: 0 });

  /** Route param: the course whose auctions these are. */
  readonly courseId = input<string>(PREVIEW_COURSES[0].id);

  protected readonly noPageSizeChoices: number[] = [];
  protected readonly auctions = signal<readonly PreviewAuction[]>(PREVIEW_AUCTIONS);
  protected readonly scope = signal<(typeof SCOPES)[number]>('ALL');
  protected readonly mode = signal<'ALL' | PreviewAuctionMode>('ALL');
  protected readonly page = signal(0);
  private readonly spent = signal(0);

  protected readonly balance = computed(
    () =>
      (PREVIEW_COURSES.find(course => course.id === this.courseId()) ?? PREVIEW_COURSES[0])
        .balance - this.spent(),
  );

  /** Purchases in progress plus every open bid: each bid holds its full amount until closing. */
  protected readonly reserved = computed(
    () =>
      PREVIEW_ORDERS_RESERVED +
      this.auctions().reduce((sum, auction) => sum + (auction.myBid ?? 0), 0),
  );

  protected readonly shown = computed(() =>
    this.auctions().filter(
      auction =>
        (this.scope() === 'ALL' || auction.myBid !== undefined) &&
        (this.mode() === 'ALL' || auction.mode === this.mode()),
    ),
  );

  /** One row: a page holds as many cards as columns fit the width. */
  protected readonly pageSize = computed(() =>
    Math.max(1, Math.floor((this.area().width + GAP) / (CARD_MIN_WIDTH + GAP))),
  );
  protected readonly currentPage = computed(() =>
    Math.min(this.page(), Math.max(0, Math.ceil(this.shown().length / this.pageSize()) - 1)),
  );
  protected readonly pageAuctions = computed(() => {
    const start = this.currentPage() * this.pageSize();
    return this.shown().slice(start, start + this.pageSize());
  });

  protected readonly scopeOptions = computed((): GenericRadioOption[] => {
    this.i18n.lang();
    return SCOPES.map(value => ({
      value,
      label: `${this.i18n.t(`marketplace.preview.auctions.scopes.${value}`)} (${
        value === 'ALL'
          ? this.auctions().length
          : this.auctions().filter(auction => auction.myBid !== undefined).length
      })`,
    }));
  });

  protected readonly modeOptions = computed((): GenericRadioOption[] => {
    this.i18n.lang();
    return MODES.map(value => ({
      value,
      label: `${this.i18n.t(
        value === 'ALL'
          ? 'marketplace.preview.auctions.allModes'
          : `marketplace.preview.auctions.modes.${value}`,
      )} (${
        value === 'ALL'
          ? this.auctions().length
          : this.auctions().filter(auction => auction.mode === value).length
      })`,
    }));
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const element = this.areaRef()?.nativeElement;
      if (!element) return;
      const observer = new ResizeObserver(([entry]) =>
        this.area.set({ width: entry.contentRect.width, height: entry.contentRect.height }),
      );
      observer.observe(element);
      destroyRef.onDestroy(() => observer.disconnect());
    });
    // Another course starts over with its own coins and the same mock auctions.
    effect(() => {
      this.courseId();
      this.spent.set(0);
      this.auctions.set(PREVIEW_AUCTIONS);
      this.page.set(0);
    });
  }

  protected setScope(scope: string | undefined): void {
    this.scope.set(scope === 'MINE' ? 'MINE' : 'ALL');
    this.page.set(0);
  }

  protected setMode(mode: string | undefined): void {
    this.mode.set((mode as 'ALL' | PreviewAuctionMode | undefined) ?? 'ALL');
    this.page.set(0);
  }

  /**
   * The card already checked the amount. Raising holds only the difference. A visible bid
   * becomes the best one; a units bid that beats the cutoff gets in.
   */
  protected placeBid(auction: PreviewAuction, amount: number): void {
    this.spent.update(spent => spent + amount - (auction.myBid ?? 0));
    this.auctions.update(auctions =>
      auctions.map(current =>
        current.id === auction.id
          ? {
              ...current,
              myBid: amount,
              bidders: current.bidders + (current.myBid === undefined ? 1 : 0),
              bestBid: current.mode === 'VISIBLE' && !current.finalPhase ? amount : current.bestBid,
            }
          : current,
      ),
    );
  }

  /** Dutch: the first to buy wins at the current price; the auction leaves the list. */
  protected buyNow(auction: PreviewAuction): void {
    const price = auction.dutch?.price ?? 0;
    if (price > this.balance()) return;
    this.spent.update(spent => spent + price);
    this.auctions.update(auctions => auctions.filter(current => current.id !== auction.id));
  }
}
