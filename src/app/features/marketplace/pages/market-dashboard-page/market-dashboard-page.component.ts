import { NgTemplateOutlet } from '@angular/common';
import { injectStudentMarketLink } from '../../data-access/student-market-link';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  GenericButton,
  GenericButtonStyle,
  GenericCard,
  GenericCarousel,
  GenericCarouselOption,
  GenericEmptyState,
  GenericIcon,
  GenericItemIcon,
  GenericPageHeader,
  GenericProgress,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { AccountingApiService } from '../../../accounting/data-access/accounting-http/accounting-api.service';
import { RegionalFormatService } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { chestIconOf } from '../../data-access/chest-icon';
import { ChestStudentService } from '../../data-access/chest-student.service';
import { auctionItemKind, auctionLotName } from '../../data-access/auction-manage-view';
import { formatCoinAmount } from '../../data-access/coin-amount.format';
import { CourseAuctionsStudentService } from '../../data-access/course-auctions-student.service';
import { CourseGoalsStudentService } from '../../data-access/course-goals-student.service';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { MarketplaceService } from '../../data-access/marketplace.service';
import { goalDeadlineState } from '../../data-access/goal-deadline';
import { formatGoalDate } from '../../data-access/goal-student-display';
import { itemIconOf } from '../../data-access/item-icon';
import { parseMarketDateTime } from '../../data-access/offer-publication';
import { MarketHeaderDataService } from '../../data-access/market-header-data.service';
import { MarketResourcesBarComponent } from '../../ui/market-resources-bar/market-resources-bar.component';
import { MarketFeaturedItem } from '../../ui/market-section-card/market-section-card.component';
import { MarketHeaderComponent } from '../market-header/market-header.component';
import { CatalogPageComponent } from '../catalog-page/catalog-page.component';
import { MARKETPLACE_HELP_TOPICS } from '../../help-topics';

/** How often the clock moves, so a deadline that passes is noticed within seconds. */
const CLOCK_TICK_MS = 5000;

/** Course showcase using the catalog's purchase flow and the student's Accounting resources. */
@Component({
  selector: 'app-market-dashboard-page',
  host: { 'data-market-viewport': '' },
  imports: [
    NgTemplateOutlet,
    TPipe,
    GenericButton,
    GenericButtonStyle,
    GenericCard,
    GenericCarousel,
    GenericEmptyState,
    GenericIcon,
    GenericItemIcon,
    GenericPageHeader,
    GenericProgress,
    GenericSkeleton,
    RouterLink,
    MarketResourcesBarComponent,
    CatalogPageComponent,
    MarketHeaderComponent,
  ],
  template: `
    <section class="showcase">
      <app-market-header
        [courseId]="courseId()"
        [courseName]="courseName()"
        [showInventory]="showInventory()"
      >
        <ng-container [ngTemplateOutlet]="catalog()?.purchaseTracking() ?? null" />
      </app-market-header>
      @if (showInventory()) {
        <section
          class="resources"
          aria-live="polite"
          [attr.aria-label]="'marketplace.resources.summary' | t"
          [attr.aria-busy]="accountLoading() || inventory.isLoading()"
        >
          @if (accountLoading() || inventory.isLoading()) {
            <generic-skeleton variant="text" [lines]="2" aria-hidden="true" />
            <p class="tpi-sr-only">{{ 'marketplace.misc.inventory.loading' | t }}</p>
          } @else if (accountError() || inventory.error()) {
            <generic-empty-state
              [title]="'marketplace.misc.inventory.loadFailedTitle' | t"
              [description]="'marketplace.misc.inventory.loadFailedDescription' | t"
            >
              <generic-button action variant="ghost" size="sm" (click)="retryResources()">
                {{ 'marketplace.misc.inventory.retry' | t }}
              </generic-button>
            </generic-empty-state>
          } @else if (account(); as state) {
            <app-market-resources-bar
              [lives]="state.currentLives"
              [maxLives]="state.maxLives"
              [shields]="shields()"
              [items]="ownedItems().length"
            />
          }
        </section>
      }
      @if (auctions.isLoading() || goals.isLoading() || chests.isLoading()) {
        <p class="tpi-sr-only" role="status">{{ 'marketplace.dashboard.loading' | t }}</p>
      }
      <generic-page-header
        [title]="'marketplace.dashboard.pageTitle' | t"
        [subtitle]="'marketplace.dashboard.pageSubtitle' | t"
      />
      <section
        class="hero-carousel"
        [attr.aria-roledescription]="'marketplace.dashboard.carouselRole' | t"
        [attr.aria-label]="'marketplace.dashboard.featured' | t"
        (pointerenter)="pauseFeaturedRotation.set(true)"
        (pointerleave)="pauseFeaturedRotation.set(false)"
        (focusin)="pauseFeaturedRotation.set(true)"
        (focusout)="resumeFeaturedRotation($event)"
      >
        @if (selectedSlide(); as slide) {
          <article class="hero" [attr.data-kind]="slide.id">
            <div class="hero-copy">
              <span class="eyebrow hero-eyebrow">
                <span class="pulse" aria-hidden="true"></span>
                {{ slide.kind | t }}
              </span>
              <h2>{{ slide.item?.name ?? slide.title }}</h2>
              @if (slide.item; as item) {
                <p>{{ item.description ?? slide.description }}</p>
                @if (slide.id === 'goal' && item.progress !== undefined) {
                  <div class="hero-progress">
                    <generic-progress
                      [value]="item.progress"
                      [max]="100"
                      [label]="'marketplace.goals.student.progressLabel' | t"
                      [valueText]="item.progressValueText ?? null"
                    />
                    <span>{{ item.facts[0].text }}</span>
                  </div>
                } @else {
                  <p class="hero-price">
                    <generic-item-icon kind="coin" [size]="22" aria-hidden="true" />
                    {{ item.facts[0].text }}
                  </p>
                }
              } @else {
                <p>{{ slide.description }}</p>
              }
              <a genericButton variant="gold" size="md" [routerLink]="slide.link">
                {{ slide.action | t }}
                <span aria-hidden="true">→</span>
              </a>
            </div>
            <div class="hero-media" aria-hidden="true">
              @if (slide.item; as item) {
                <generic-item-icon
                  [kind]="item.icon.kind"
                  [tier]="item.icon.tier"
                  [variant]="item.icon.variant"
                  [size]="168"
                />
              } @else {
                <generic-icon [name]="slide.icon" [size]="168" />
              }
            </div>
            <div class="hero-arrows">
              <generic-button
                variant="ghost"
                size="sm"
                iconOnly
                [ariaLabel]="'marketplace.dashboard.previous' | t"
                (click)="stepFeatured(-1)"
              >
                <generic-icon name="arrow-left" [size]="18" />
              </generic-button>
              <span class="hero-count" aria-live="polite" aria-atomic="true">
                {{ selectedSlideIndex() + 1 }} / {{ featuredSlides().length }}
              </span>
              <generic-button
                variant="ghost"
                size="sm"
                iconOnly
                [ariaLabel]="'marketplace.dashboard.next' | t"
                (click)="stepFeatured(1)"
              >
                <generic-icon name="arrow-right" [size]="18" />
              </generic-button>
            </div>
          </article>
          @if (featuredSlides().length > 1) {
            <generic-carousel
              class="hero-picker"
              [label]="'marketplace.dashboard.pickFeatured' | t"
              [previousLabel]="'marketplace.dashboard.previous' | t"
              [nextLabel]="'marketplace.dashboard.next' | t"
              [options]="featuredOptions()"
              [value]="selectedFeatured()"
              [loop]="true"
              (valueChange)="selectedFeatured.set($event)"
            />
          }
        } @else if (
          storefront.isLoading() || auctions.isLoading() || goals.isLoading() || chests.isLoading()
        ) {
          <generic-skeleton variant="card" aria-hidden="true" />
          <p class="tpi-sr-only" role="status">{{ 'marketplace.dashboard.loading' | t }}</p>
        } @else {
          <generic-empty-state
            [title]="'marketplace.dashboard.noFeaturedTitle' | t"
            [description]="'marketplace.dashboard.noFeaturedDescription' | t"
          />
        }
      </section>

      <div class="section-title">
        <generic-page-header [title]="'marketplace.dashboard.recommendations' | t" [level]="2" />
        <a genericButton variant="link" [routerLink]="marketLink(courseId(), 'catalog')">
          {{ 'marketplace.dashboard.viewStore' | t }}
          <span aria-hidden="true">→</span>
        </a>
      </div>
      @if (showInventory()) {
        <app-catalog-page
          [courseId]="courseId()"
          [showcase]="true"
          [showcaseLimit]="3"
          [showHeading]="false"
          [emptyTitle]="'marketplace.dashboard.noFeaturedTitle' | t"
          [emptyDescription]="'marketplace.dashboard.noFeaturedDescription' | t"
          (resourcesChanged)="retryResources()"
        />
      }
      <div class="mini-grid">
        <generic-card padding="md">
          <div class="mini">
            <span class="eyebrow">{{ 'marketplace.dashboard.goalMiniEyebrow' | t }}</span>
            <h3>{{ featuredGoal()?.name ?? ('marketplace.dashboard.teasers.community' | t) }}</h3>
            <p>
              {{
                featuredGoal()?.facts?.[0]?.text ??
                  ('marketplace.dashboard.communityDescription' | t)
              }}
            </p>
            @if (featuredGoal()?.progress !== undefined) {
              <generic-progress
                [value]="featuredGoal()?.progress ?? 0"
                [max]="100"
                [label]="'marketplace.goals.student.progressLabel' | t"
                [valueText]="featuredGoal()?.progressValueText ?? null"
              />
            }
            <a genericButton variant="link" [routerLink]="marketLink(courseId(), 'goals')">
              {{ 'marketplace.dashboard.viewGoals' | t }}
              <span aria-hidden="true">→</span>
            </a>
          </div>
        </generic-card>
        <generic-card padding="md">
          <div class="mini">
            <span class="eyebrow">{{ 'marketplace.dashboard.chestMiniEyebrow' | t }}</span>
            <h3>{{ 'marketplace.dashboard.chestMiniTitle' | t }}</h3>
            <p>{{ 'marketplace.dashboard.chestMiniDescription' | t }}</p>
            <a genericButton variant="link" [routerLink]="marketLink(courseId(), 'chests')">
              {{ 'marketplace.dashboard.viewChests' | t }}
              <span aria-hidden="true">→</span>
            </a>
          </div>
        </generic-card>
      </div>
    </section>
  `,
  styleUrl: './market-dashboard-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarketDashboardPageComponent {
  protected readonly helpTopics = MARKETPLACE_HELP_TOPICS;
  protected readonly catalog = viewChild(CatalogPageComponent);
  readonly marketLink = injectStudentMarketLink();
  private readonly headerData = inject(MarketHeaderDataService);
  private readonly context = inject(CourseMarketContextService);

  readonly courseId = input.required<string>();
  readonly courseName = this.context.courseName(() => this.courseId());
  readonly showInventory = this.context.canSeeOwnInventory;
  readonly canManageCatalog = this.context.canManageCatalog;
  private readonly ownCourse = (): string | undefined =>
    this.showInventory() ? this.courseId() : undefined;
  readonly account = computed(() => this.headerData.accountOf(this.ownCourse()));
  readonly accountLoading = computed(() => this.headerData.accountLoadingOf(this.ownCourse()));
  readonly accountError = computed(() => this.headerData.accountErrorOf(this.ownCourse()));
  private readonly api = inject(AccountingApiService);
  readonly inventory = this.api.myItemsResource(this.ownCourse);
  readonly ownedItems = computed(() =>
    this.inventory.error()
      ? []
      : (this.inventory.value()?.items ?? []).filter(item => item.status !== 'CONSUMED'),
  );
  readonly shields = computed(
    () => this.ownedItems().filter(item => item.itemType === 'SHIELD').length,
  );

  private readonly i18n = inject(I18nPort);
  private readonly format = inject(RegionalFormatService);
  protected readonly auctions = inject(CourseAuctionsStudentService).openAuctions(this.ownCourse);
  // tpi-market sorts server-side: PROGRESS puts the goal closest to its target first, so one is enough.
  protected readonly goals = inject(CourseGoalsStudentService).list(this.ownCourse, () => ({
    page: 0,
    size: 1,
    statuses: ['OPEN'],
    sort: 'PROGRESS',
  }));
  protected readonly chests = inject(ChestStudentService).chests(this.ownCourse);
  protected readonly storefront = inject(MarketplaceService).catalog({
    courseId: this.ownCourse,
    page: () => 0,
    size: () => 1,
  });

  readonly selectedFeatured = signal('auction');
  readonly pauseFeaturedRotation = signal(false);
  readonly featuredSlides = computed(() => {
    const slides = [
      {
        id: 'auction',
        kind: 'marketplace.dashboard.featuredKinds.auction',
        title: this.i18n.t('marketplace.dashboard.teasers.auction'),
        description: this.i18n.t('marketplace.dashboard.auctionDescription'),
        action: 'marketplace.dashboard.viewAuctions',
        link: this.marketLink(this.courseId(), 'auctions'),
        icon: 'clock' as const,
        item: this.featuredAuction(),
      },
      {
        id: 'item',
        kind: 'marketplace.dashboard.featuredKinds.item',
        title: this.i18n.t('marketplace.dashboard.featuredKinds.item'),
        description: '',
        action: 'marketplace.dashboard.viewStore',
        link: this.marketLink(this.courseId(), 'catalog'),
        icon: 'bag' as const,
        item: this.featuredOffer(),
      },
      {
        id: 'goal',
        kind: 'marketplace.dashboard.featuredKinds.goal',
        title: this.i18n.t('marketplace.dashboard.teasers.community'),
        description: this.i18n.t('marketplace.dashboard.communityDescription'),
        action: 'marketplace.dashboard.viewGoals',
        link: this.marketLink(this.courseId(), 'goals'),
        icon: 'users' as const,
        item: this.featuredGoal(),
      },
      {
        id: 'chest',
        kind: 'marketplace.dashboard.featuredKinds.chest',
        title: this.i18n.t('marketplace.dashboard.teasers.chest'),
        description: this.i18n.t('marketplace.dashboard.chestsDescription'),
        action: 'marketplace.dashboard.viewChests',
        link: this.marketLink(this.courseId(), 'chests'),
        icon: 'key' as const,
        item: this.featuredChest(),
      },
    ];
    return slides.filter(
      slide =>
        slide.item != null ||
        (slide.id === 'item' && this.storefront.isLoading()) ||
        (slide.id === 'goal' && this.goals.isLoading()) ||
        (slide.id === 'auction' && this.auctions.isLoading()) ||
        (slide.id === 'chest' && this.chests.isLoading()),
    );
  });
  readonly featuredOptions = computed<GenericCarouselOption[]>(() =>
    this.featuredSlides().map(slide => ({
      value: slide.id,
      label: slide.item?.name ?? slide.title,
    })),
  );
  readonly selectedSlide = computed(
    () =>
      this.featuredSlides().find(slide => slide.id === this.selectedFeatured()) ??
      this.featuredSlides()[0],
  );
  readonly selectedSlideIndex = computed(() =>
    Math.max(
      0,
      this.featuredSlides().findIndex(slide => slide.id === this.selectedSlide()?.id),
    ),
  );

  protected stepFeatured(direction: number): void {
    const slides = this.featuredSlides();
    if (slides.length === 0) return;
    const nextIndex = (this.selectedSlideIndex() + direction + slides.length) % slides.length;
    this.selectedFeatured.set(slides[nextIndex].id);
  }

  private readonly featuredOffer = computed<MarketFeaturedItem | null>(() => {
    const offer = this.storefront.value()?.content?.[0];
    if (!offer) return null;
    const icon = itemIconOf(offer.itemType, offer, offer.configuration);
    return {
      name: offer.name,
      icon: { kind: auctionItemKind(offer.itemType), tier: icon.shape, variant: icon.variant },
      facts: [{ text: this.coins(offer.coinPrice), coins: true }],
      description: offer.description ?? undefined,
    };
  });

  /** Ticks so a deadline that passes while the page is open takes its auction or goal off the card. */
  private readonly now = signal(Date.now());

  /**
   * The open auction that closes first. It is its own computed so the clock only matters here: the
   * same auction keeps the same reference across ticks, and the card is not rebuilt (which would
   * reset its zoom) until the clock really changes which auction is next.
   */
  private readonly nextAuction = computed(() => {
    const now = this.now();
    // tpi-market sends zoneless UTC times: `Date.parse` would read them in the browser's zone.
    const endsAt = (a: { endsAt?: string | null }): number =>
      parseMarketDateTime(a.endsAt)?.getTime() ?? 0;
    return (this.auctions.value() ?? [])
      .filter(a => a.status === 'OPEN' && endsAt(a) > now)
      .sort((a, b) => endsAt(a) - endsAt(b))[0];
  });

  /** The goal to feature, unless its deadline passed; stable across ticks like `nextAuction`. */
  private readonly nextGoal = computed(() => {
    const goal = this.goals.value()?.content?.[0];
    if (goal?.status !== 'OPEN') return undefined;
    const isExpired = goalDeadlineState(goal, new Date(this.now())) === 'CLOSING';
    return isExpired ? undefined : goal;
  });

  /** The open auction that closes first. Without one (or while loading or failed) the card teases. */
  protected readonly featuredAuction = computed<MarketFeaturedItem | null>(() => {
    if (this.auctions.error()) return null;
    const next = this.nextAuction();
    if (!next) return null;
    const { lot } = next;
    const name = auctionLotName(this.i18n, lot);
    const icon = itemIconOf(lot?.itemType, lot, lot?.configuration);
    // The best bid is hidden in a blind auction or phase: then the starting amount is shown.
    const bid =
      next.bestBid != null
        ? this.i18n.t('marketplace.dashboard.auctionBid', { amount: this.coins(next.bestBid) })
        : this.i18n.t('marketplace.dashboard.auctionBase', {
            amount: this.coins(next.baseAmount ?? 0),
          });
    return {
      name,
      icon: { kind: auctionItemKind(lot?.itemType), tier: icon.shape, variant: icon.variant },
      facts: [{ text: bid, coins: true }, { text: this.closes(next.endsAt!) }],
      description: lot?.description ?? undefined,
    };
  });

  /** The open goal closest to its target; once its deadline passes the card teases instead. */
  protected readonly featuredGoal = computed<MarketFeaturedItem | null>(() => {
    if (this.goals.error()) return null;
    const goal = this.nextGoal();
    if (!goal) return null;
    const reward = goal.rewardItem;
    const icon = itemIconOf(reward?.itemType, reward, reward?.configuration);
    const progress = this.i18n.t('marketplace.dashboard.goalProgress', {
      confirmed: this.coins(goal.confirmedAmount),
      target: this.coins(goal.targetAmount),
      percent: String(Math.round(goal.progressPercent)),
    });
    return {
      name: goal.title,
      icon: {
        kind: goal.benefitType === 'EXTERNAL' ? 'trophy' : auctionItemKind(reward?.itemType),
        tier: icon.shape,
        variant: icon.variant,
      },
      facts: [{ text: progress, coins: true }, { text: this.closes(goal.closesAt) }],
      progress: Math.min(100, goal.progressPercent),
      progressValueText: this.i18n.t('marketplace.goals.student.progressValue', {
        confirmed: this.coins(goal.confirmedAmount),
        target: this.coins(goal.targetAmount),
        percent: goal.progressPercent,
      }),
    };
  });

  /** The cheapest published chest, the easiest one to open. */
  protected readonly featuredChest = computed<MarketFeaturedItem | null>(() => {
    if (this.chests.error()) return null;
    const chest = [...(this.chests.value() ?? [])].sort((a, b) => a.coinPrice - b.coinPrice)[0];
    if (!chest) return null;
    const { kind, shape, variant } = chestIconOf(chest);
    return {
      name: chest.name,
      icon: { kind, tier: shape, variant },
      facts: [{ text: this.coins(chest.coinPrice), coins: true }],
      description: chest.description ?? undefined,
    };
  });

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), CLOCK_TICK_MS);
    const destroyRef = inject(DestroyRef);
    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const rotation = reducedMotion
      ? undefined
      : setInterval(() => {
          const slides = this.featuredSlides();
          if (slides.length > 1 && !this.pauseFeaturedRotation()) {
            this.selectedFeatured.set(slides[(this.selectedSlideIndex() + 1) % slides.length].id);
          }
        }, 7000);
    destroyRef.onDestroy(() => {
      clearInterval(timer);
      if (rotation !== undefined) clearInterval(rotation);
    });
  }

  protected resumeFeaturedRotation(event: FocusEvent): void {
    const section = event.currentTarget;
    if (
      section instanceof HTMLElement &&
      event.relatedTarget instanceof Node &&
      section.contains(event.relatedTarget)
    ) {
      return;
    }
    this.pauseFeaturedRotation.set(false);
  }

  private coins(amount: number): string {
    return formatCoinAmount(this.i18n, amount);
  }

  private closes(value: string): string {
    return this.i18n.t('marketplace.dashboard.closes', {
      date: formatGoalDate(value, this.format),
    });
  }

  protected retryResources(): void {
    this.headerData.reloadAccount();
    this.inventory.reload();
  }
}
