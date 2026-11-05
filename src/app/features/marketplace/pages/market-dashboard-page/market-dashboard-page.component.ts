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
  GenericCallout,
  GenericCard,
  GenericEmptyState,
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
import { goalDeadlineState } from '../../data-access/goal-deadline';
import { formatGoalDate } from '../../data-access/goal-student-display';
import { itemIconOf } from '../../data-access/item-icon';
import { parseMarketDateTime } from '../../data-access/offer-publication';
import { MarketHeaderDataService } from '../../data-access/market-header-data.service';
import { MarketResourcesBarComponent } from '../../ui/market-resources-bar/market-resources-bar.component';
import {
  MarketFeaturedItem,
  MarketSectionCardComponent,
} from '../../ui/market-section-card/market-section-card.component';
import { MarketHeaderComponent } from '../market-header/market-header.component';
import { CatalogPageComponent } from '../catalog-page/catalog-page.component';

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
    GenericCallout,
    GenericCard,
    GenericEmptyState,
    GenericSkeleton,
    RouterLink,
    MarketResourcesBarComponent,
    CatalogPageComponent,
    MarketHeaderComponent,
    MarketSectionCardComponent,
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
            <!-- Partial failure: the rest of the showcase stays, so a callout names what failed. -->
            <generic-callout tone="danger" density="compact" [title]="resourcesErrorTitle() | t">
              <p>{{ 'marketplace.misc.inventory.loadFailedDescription' | t }}</p>
              <generic-button action variant="ghost" size="sm" (click)="retryResources()">
                {{ 'marketplace.misc.inventory.retry' | t }}
              </generic-button>
            </generic-callout>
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
      <div class="dashboard" [class.no-shop]="!showInventory() && !canManageCatalog()">
        @if (showInventory()) {
          <generic-card class="shop-widget" padding="md">
            <app-catalog-page
              [courseId]="courseId()"
              [showcase]="true"
              (resourcesChanged)="retryResources()"
            />
          </generic-card>
        } @else if (canManageCatalog()) {
          <generic-card class="shop-widget manage-widget" padding="md">
            <generic-empty-state
              [title]="'marketplace.manage.heading' | t"
              [description]="'marketplace.manage.subtitle' | t"
            >
              <a
                genericButton
                action
                variant="gold"
                size="sm"
                [routerLink]="['/marketplace/manage', courseId()]"
              >
                {{ 'marketplace.misc.vitrina.manage' | t }}
              </a>
            </generic-empty-state>
          </generic-card>
        }

        <app-market-section-card
          icon="clock"
          [heading]="'marketplace.dashboard.teasers.auction' | t"
          [description]="'marketplace.dashboard.auctionDescription' | t"
          [link]="marketLink(courseId(), 'auctions')"
          [linkLabel]="'marketplace.dashboard.viewAuctions' | t"
          [featured]="featuredAuction()"
          [loading]="auctions.isLoading()"
          [error]="!!auctions.error()"
          (retry)="auctions.reload()"
        />
        <app-market-section-card
          icon="users"
          [heading]="'marketplace.dashboard.teasers.community' | t"
          [description]="'marketplace.dashboard.communityDescription' | t"
          [link]="marketLink(courseId(), 'goals')"
          [linkLabel]="'marketplace.dashboard.viewGoals' | t"
          buttonVariant="primary"
          [featured]="featuredGoal()"
          [loading]="goals.isLoading()"
          [error]="!!goals.error()"
          (retry)="goals.reload()"
        />
        <app-market-section-card
          icon="key"
          [heading]="'marketplace.dashboard.teasers.chest' | t"
          [description]="'marketplace.dashboard.chestsDescription' | t"
          [link]="marketLink(courseId(), 'chests')"
          [linkLabel]="'marketplace.dashboard.viewChests' | t"
          [featured]="featuredChest()"
          [loading]="chests.isLoading()"
          [error]="!!chests.error()"
          (retry)="chests.reload()"
        />
      </div>
    </section>
  `,
  styleUrl: './market-dashboard-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarketDashboardPageComponent {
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
  /** Names what failed: the lives (account), the inventory, or both. */
  readonly resourcesErrorTitle = computed(() => {
    const account = !!this.accountError();
    const inventory = !!this.inventory.error();
    if (account && inventory) return 'marketplace.misc.inventory.resourcesFailedTitle';
    return account
      ? 'marketplace.misc.inventory.livesFailedTitle'
      : 'marketplace.misc.inventory.loadFailedTitle';
  });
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
    };
  });

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), CLOCK_TICK_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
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
