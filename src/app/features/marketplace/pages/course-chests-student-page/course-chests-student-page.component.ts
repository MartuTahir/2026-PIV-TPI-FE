import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  GenericBadge,
  GenericButton,
  GenericEmptyState,
  GenericIcon,
  GenericItemIcon,
  GenericPagination,
  GenericSkeleton,
  ItemIconVariant,
  ItemKind,
  Tone,
} from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';
import { WalletFlightService } from '../../../../core/layout/wallet-flight/wallet-flight.service';
import { generateUuidV4 } from '../../../../core/utils/secure-random-uuid';
import { ToastService } from '../../../../core/services/toast.service';
import { ErrorStateComponent } from '../../../../core/ui/error-state/error-state.component';
import {
  ChestRarity,
  ChestStudentPrize,
  ChestStudentView,
  OrderChestReward,
  compareRarity,
  isCoinsPrize,
  toChestOrderStatusEvent,
} from '../../data-access/chest.models';
import { chestPrizeKind, chestPrizeLabel } from '../../data-access/chest-prize-display';
import { isFinalOrderStatus } from '../../data-access/order-status.models';
import { ChestStudentService } from '../../data-access/chest-student.service';
import { CourseMarketContextService } from '../../data-access/course-market-context.service';
import { chestErrorMessage, marketErrorMessage } from '../../data-access/market-api-error';
import { MarketHeaderDataService } from '../../data-access/market-header-data.service';
import { ChestCardComponent } from '../../ui/chest-card/chest-card.component';
import { ChestPrizeCardComponent } from '../../ui/chest-prize-card/chest-prize-card.component';
import {
  bestPrizeRarity,
  chestRarityBadgeStyle,
  chestRarityClass,
  chestRarityTone,
} from '../../ui/chest-rarity/chest-rarity';
import {
  ChestRouletteComponent,
  ChestSpinRound,
} from '../../ui/chest-roulette/chest-roulette.component';
import { MarketHeaderComponent } from '../market-header/market-header.component';
import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { MARKETPLACE_HELP_TOPICS } from '../../help-topics';

/**
 * When the account is read again after a coins prize, counted from the roulette stop: Accounting
 * credits the coins a few seconds after the order is confirmed (DEC-034), so the reload that
 * follows the stop may still show the balance without them.
 */
export const CHEST_COINS_CREDIT_RELOADS_MS: readonly number[] = [2000, 5000, 10000];

/**
 * When the banner stops saying the coins arrive in seconds, if the balance still lacks them: the
 * last reload of {@link CHEST_COINS_CREDIT_RELOADS_MS} plus the time its answer takes.
 */
export const CHEST_COINS_CREDIT_LATE_MS = 15000;

/**
 * Course chests student page (US-12003 & US-12004).
 * Allows students to browse published chests, inspect possible prizes and odds,
 * and purchase/open chests through an accessible, synchronized prize roulette.
 */
@Component({
  selector: 'app-course-chests-student-page',
  host: { 'data-market-viewport': '' },
  imports: [
    ChestCardComponent,
    ChestPrizeCardComponent,
    ChestRouletteComponent,
    ErrorStateComponent,
    GenericBadge,
    GenericButton,
    GenericEmptyState,
    GenericIcon,
    GenericItemIcon,
    GenericPagination,
    GenericSkeleton,
    MarketHeaderComponent,
    HelpHintComponent,
    TPipe,
  ],
  template: `
    <app-market-header
      [courseId]="courseId()"
      [courseName]="courseName()"
      [showInventory]="showInventory()"
    />

    <section class="chests-page" [attr.aria-label]="'marketplace.chests.student.title' | t">
      <header class="page-head">
        <div class="head-text">
          <div class="title-with-hint">
            <h2 class="page-title">{{ 'marketplace.chests.student.title' | t }}</h2>
            <app-help-hint [topic]="helpTopics.chests" />
          </div>
        </div>
      </header>

      <div class="sr-only" role="status" aria-live="polite">
        {{ announcement() }}
      </div>

      @if (chestsResource.isLoading() && !chestsResource.hasValue()) {
        <div class="loading-grid">
          @for (_ of [1, 2, 3, 4, 5, 6]; track $index) {
            <generic-skeleton height="260px" />
          }
        </div>
      } @else if (chestsResource.error()) {
        <app-error-state
          [title]="'marketplace.chests.student.errorTitle' | t"
          [description]="loadErrorMessage()"
          (retry)="chestsResource.reload()"
        />
      } @else if (totalChests() === 0) {
        <div class="empty">
          <generic-empty-state
            [title]="'marketplace.chests.student.emptyTitle' | t"
            [description]="'marketplace.chests.student.emptyDescription' | t"
          />
        </div>
      } @else {
        @if (selected(); as chest) {
          <section class="open-view" [attr.aria-label]="chest.name">
            <div class="open-head">
              <generic-button
                variant="secondary"
                size="sm"
                [disabled]="isBusy()"
                (click)="closeChest()"
              >
                <generic-icon name="chevron" [size]="16" />
                {{ 'marketplace.chests.student.back' | t }}
              </generic-button>
              <h3 class="open-title">{{ chest.name }}</h3>
              <generic-badge
                size="md"
                appearance="soft"
                [tone]="chestTone(chest)"
                [style]="chestBadgeStyle(chest)"
              >
                {{ 'marketplace.chests.rarity.' + chestBestRarity(chest) | t }}
              </generic-badge>
            </div>

            <app-chest-roulette
              [prizes]="chest.prizes"
              [round]="round()"
              [waiting]="purchasing() || tracking()"
              (stopped)="onRouletteStopped($event)"
            />

            <div class="open-actions">
              <div class="action-status" role="status">
                @if (wonPrize(); as prize) {
                  <div [class]="'won-banner ' + prizeRarityClass(prize.rarity)">
                    <generic-item-icon
                      [kind]="prizeKind(prize)"
                      [tier]="prize.iconShape ?? 1"
                      [variant]="prizeIconVariant(prize.iconVariant)"
                      [size]="32"
                    />
                    <span class="won-texts">
                      <span class="won-text">
                        @if (lifeNotCredited()) {
                          {{
                            'marketplace.chests.student.lifeNotCredited'
                              | t: { name: wonPrizeLabel(prize) }
                          }}
                        } @else {
                          {{
                            'marketplace.chests.student.youWon' | t: { name: wonPrizeLabel(prize) }
                          }}
                        }
                      </span>
                      @if (wonCoins()) {
                        <!-- Accounting credits the coins after the order is confirmed (DEC-034). -->
                        <span class="won-note">
                          {{
                            (coinsCreditLate()
                              ? 'marketplace.chests.student.coinsCreditLate'
                              : 'marketplace.chests.student.coinsCreditedSoon'
                            ) | t
                          }}
                        </span>
                      }
                    </span>
                  </div>
                } @else if (confirmedPendingPrize()) {
                  <div class="won-banner won-banner-pending">
                    <generic-icon name="check" [size]="20" />
                    <span class="won-text">
                      {{ 'marketplace.chests.student.confirmedPrizePending' | t }}
                    </span>
                    <generic-button
                      variant="secondary"
                      size="sm"
                      [disabled]="isBusy()"
                      (click)="retryLoadPrize()"
                    >
                      {{ 'marketplace.chests.student.retryLoadPrize' | t }}
                    </generic-button>
                  </div>
                } @else if (isBusy()) {
                  <!-- The roulette is the feedback; without motion this text stands in for it. -->
                  <span class="muted busy-text" aria-hidden="true">
                    {{ 'marketplace.chests.student.spinning' | t }}
                  </span>
                } @else if (!hasEnoughBalance()) {
                  <span class="muted error-text">
                    {{
                      'marketplace.chests.student.insufficientBalance'
                        | t: { price: chest.coinPrice, balance: balance() }
                    }}
                  </span>
                } @else if (isLimitReached()) {
                  <span class="muted error-text">
                    {{ 'marketplace.chests.student.limitReached' | t }}
                  </span>
                }
              </div>

              <div class="buttons-row">
                @if (wonPrize() || confirmedPendingPrize()) {
                  <generic-button
                    variant="primary"
                    size="md"
                    [disabled]="!canOpen()"
                    (click)="openChest(chest)"
                  >
                    {{ 'marketplace.chests.student.openAnother' | t: { price: chest.coinPrice } }}
                  </generic-button>
                  <generic-button variant="secondary" size="md" (click)="closeChest()">
                    {{ 'marketplace.chests.student.back' | t }}
                  </generic-button>
                } @else {
                  <generic-button
                    variant="primary"
                    size="md"
                    [disabled]="!canOpen()"
                    (click)="openChest(chest)"
                  >
                    {{ 'marketplace.chests.student.openFor' | t: { price: chest.coinPrice } }}
                  </generic-button>
                }
              </div>
            </div>

            <div class="prizes-section">
              <div class="prizes-head">
                <h4 class="prizes-title">{{ 'marketplace.chests.student.prizesTitle' | t }}</h4>
                @if (chest.purchaseLimit; as limit) {
                  <span class="limit-info">
                    {{
                      'marketplace.chests.student.remainingInPeriod'
                        | t: { remaining: limit.remainingInPeriod, max: limit.maxPerStudent }
                    }}
                  </span>
                }
              </div>
              <div class="prizes-grid">
                @for (prize of sortedPrizes(chest.prizes); track prize.prizeId) {
                  <app-chest-prize-card
                    [prize]="prize"
                    [showProbability]="chest.showProbabilities"
                  />
                }
              </div>
            </div>
          </section>
        } @else {
          <section class="picker-view" [attr.aria-label]="'marketplace.chests.student.title' | t">
            <div class="grid">
              @for (chest of pageChests(); track chest.chestId) {
                <app-chest-card [chest]="chest" (selected)="selectChest($event)" />
              }
            </div>

            @if (totalChests() > pageSize) {
              <div class="pagination-wrapper">
                <generic-pagination
                  [page]="page()"
                  [pageSize]="pageSize"
                  [pageSizeOptions]="noPageSizeOptions"
                  [total]="totalChests()"
                  [noun]="'marketplace.chests.student.noun' | t"
                  [showingLabel]="'common.pagination.showing' | t"
                  [ofLabel]="'common.pagination.of' | t"
                  [pageSizeLabel]="'common.pagination.pageSize' | t"
                  [navLabel]="'common.pagination.nav' | t"
                  [previousLabel]="'common.pagination.previous' | t"
                  [nextLabel]="'common.pagination.next' | t"
                  [pageLabel]="'common.pagination.page' | t"
                  (pageChange)="onPageChange($event)"
                />
              </div>
            }
          </section>
        }
      }
    </section>
  `,
  styleUrl: './course-chests-student-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseChestsStudentPageComponent {
  protected readonly helpTopics = MARKETPLACE_HELP_TOPICS;
  private readonly chestsService = inject(ChestStudentService);
  private readonly headerData = inject(MarketHeaderDataService);
  private readonly context = inject(CourseMarketContextService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);
  private readonly destroyRef = inject(DestroyRef);
  private readonly walletFlight = inject(WalletFlightService);

  readonly courseId = input.required<string>();

  protected readonly courseName = this.context.courseName(() => this.courseId());
  protected readonly showInventory = this.context.canSeeOwnInventory;

  protected readonly chestsResource = this.chestsService.chests(() => this.courseId());

  private readonly wallet = computed(() => this.headerData.walletOf(this.courseId()));
  protected readonly balance = computed(() => this.wallet()?.available ?? 0);

  protected readonly pageSize = 6;
  protected readonly noPageSizeOptions: number[] = [];
  protected readonly page = signal(0);

  protected readonly totalChests = computed(() => this.chestsResource.value()?.length ?? 0);
  protected readonly pageChests = computed(() => {
    const list = this.chestsResource.value() ?? [];
    const start = this.page() * this.pageSize;
    return list.slice(start, start + this.pageSize);
  });

  private readonly selectedChestId = signal<number | null>(null);
  readonly selected = computed(() => {
    if (this.chestsResource.error()) return null;
    const id = this.selectedChestId();
    return this.chestsResource.value()?.find(chest => chest.chestId === id) ?? null;
  });
  readonly purchasing = signal(false);
  readonly tracking = signal(false);
  readonly spinning = signal(false);
  readonly round = signal<ChestSpinRound | null>(null);
  readonly wonPrize = signal<OrderChestReward | null>(null);
  /** The student had every life when the chest was opened: a life prize cannot be credited. */
  private readonly livesFullAtOpen = signal(false);
  /** The drawn life was lost to the lives cap (`LIFE_PRIZE_AT_CAP`), so it is not a win. */
  readonly lifeNotCredited = computed(
    () => this.wonPrize()?.itemType === 'LIFE' && this.livesFullAtOpen(),
  );
  readonly confirmedPendingPrize = signal<string | null>(null);
  readonly announcement = signal('');
  /** The drawn prize is coins: they reach the balance a few seconds later. */
  readonly wonCoins = computed(() => {
    const prize = this.wonPrize();
    return prize != null && isCoinsPrize(prize);
  });

  /** Balance the drawn coins should leave: the one before the opening, minus the price, plus them. */
  private readonly coinsCreditTarget = signal<number | null>(null);
  /** {@link CHEST_COINS_CREDIT_LATE_MS} went by since the roulette stopped on coins. */
  private readonly coinsCreditDeadlinePassed = signal(false);
  /**
   * The coins did not show up in the balance by {@link CHEST_COINS_CREDIT_LATE_MS}: the banner
   * stops promising seconds and tells the student to check later. It clears if they arrive.
   */
  readonly coinsCreditLate = computed(() => {
    const target = this.coinsCreditTarget();
    return (
      this.wonCoins() &&
      this.coinsCreditDeadlinePassed() &&
      target != null &&
      this.balance() < target
    );
  });

  /** Balance before the last opening was charged, to know when the coins of its prize arrived. */
  private balanceAtOpen = 0;
  private creditReloads: ReturnType<typeof setTimeout>[] = [];

  private readonly purchaseKeys = new Map<number, string>();
  private currentNonce = 0;

  constructor() {
    this.destroyRef.onDestroy(() => this.cancelCreditReloads());
  }

  protected readonly isBusy = computed(
    () => this.purchasing() || this.tracking() || this.spinning(),
  );

  protected readonly hasEnoughBalance = computed(() => {
    const c = this.selected();
    return c ? this.balance() >= c.coinPrice : false;
  });

  protected readonly isLimitReached = computed(() => {
    const c = this.selected();
    const lim = c?.purchaseLimit;
    return lim != null && lim.remainingInPeriod <= 0;
  });

  protected readonly canOpen = computed(
    () =>
      !this.isBusy() &&
      !this.chestsResource.isLoading() &&
      this.hasEnoughBalance() &&
      !this.isLimitReached(),
  );

  protected readonly loadErrorMessage = computed(() => {
    const err = this.chestsResource.error();
    return marketErrorMessage(this.i18n, err, this.i18n.t('marketplace.chests.student.errorTitle'));
  });

  selectChest(chest: ChestStudentView): void {
    this.selectedChestId.set(chest.chestId);
    this.wonPrize.set(null);
    this.confirmedPendingPrize.set(null);
    this.round.set(null);
  }

  closeChest(): void {
    if (this.isBusy()) return;
    this.selectedChestId.set(null);
    this.wonPrize.set(null);
    this.confirmedPendingPrize.set(null);
    this.round.set(null);
  }

  openChest(chest: ChestStudentView): void {
    if (!this.canOpen()) return;

    if (this.wonPrize() != null || this.confirmedPendingPrize() != null) {
      this.purchaseKeys.delete(chest.chestId);
    }

    this.resetCoinsCredit();
    this.balanceAtOpen = this.balance();
    this.purchasing.set(true);
    this.wonPrize.set(null);
    this.confirmedPendingPrize.set(null);
    this.announcement.set(this.i18n.t('marketplace.chests.student.spinning'));
    const account = this.headerData.accountOf(this.courseId());
    this.livesFullAtOpen.set(!!account && account.currentLives >= account.maxLives);

    const idempotencyKey = this.purchaseKeys.get(chest.chestId) ?? generateUuidV4();
    this.purchaseKeys.set(chest.chestId, idempotencyKey);

    this.chestsService.purchase(this.courseId(), chest.chestId, { idempotencyKey }).subscribe({
      next: res => {
        this.purchasing.set(false);
        this.tracking.set(true);
        this.spinning.set(true);

        this.chestsService
          .trackOrder(res.orderId)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: event => {
              if (event.status === 'CONFIRMED' && event.drawnPrize) {
                this.purchaseKeys.delete(chest.chestId);
                this.tracking.set(false);
                this.currentNonce++;
                this.round.set({ winner: event.drawnPrize, nonce: this.currentNonce });
              } else if (event.status === 'CONFIRMED') {
                this.purchaseKeys.delete(chest.chestId);
                this.tracking.set(false);
                this.spinning.set(false);
                this.confirmedPendingPrize.set(res.orderId);
                this.toast.success(
                  this.i18n.t('marketplace.chests.student.confirmedTitle'),
                  this.i18n.t('marketplace.chests.student.confirmedPrizePending'),
                );
                this.announcement.set(
                  this.i18n.t('marketplace.chests.student.confirmedPrizePending'),
                );
                this.headerData.reloadAccount();
                this.chestsResource.reload();
              } else if (isFinalOrderStatus(event.status)) {
                this.purchaseKeys.delete(chest.chestId);
                this.tracking.set(false);
                this.spinning.set(false);
                const msg = chestErrorMessage(
                  this.i18n,
                  event,
                  this.i18n.t('marketplace.chests.student.orderFailed'),
                );
                this.toast.error(this.i18n.t('marketplace.chests.student.errorTitle'), msg);
                this.headerData.reloadAccount();
                this.chestsResource.reload();
              }
            },
            error: err => {
              this.tracking.set(false);
              this.spinning.set(false);
              const msg = chestErrorMessage(
                this.i18n,
                err,
                this.i18n.t('marketplace.chests.student.orderFailed'),
              );
              this.toast.error(this.i18n.t('marketplace.chests.student.errorTitle'), msg);
              this.headerData.reloadAccount();
              this.chestsResource.reload();
            },
          });
      },
      error: err => {
        this.purchasing.set(false);
        const msg = chestErrorMessage(
          this.i18n,
          err,
          this.i18n.t('marketplace.chests.student.orderFailed'),
        );
        this.toast.error(this.i18n.t('marketplace.chests.student.errorTitle'), msg);
        this.headerData.reloadAccount();
        this.chestsResource.reload();
      },
    });
  }

  retryLoadPrize(): void {
    const orderId = this.confirmedPendingPrize();
    const chest = this.selected();
    if (!orderId || !chest || this.isBusy()) return;

    this.tracking.set(true);
    this.chestsService.getOrder(orderId).subscribe({
      next: detail => {
        this.tracking.set(false);
        const event = toChestOrderStatusEvent(detail);
        if (event.drawnPrize) {
          this.confirmedPendingPrize.set(null);
          this.spinning.set(true);
          this.currentNonce++;
          this.round.set({ winner: event.drawnPrize, nonce: this.currentNonce });
        } else {
          this.toast.info(
            this.i18n.t('marketplace.chests.student.confirmedTitle'),
            this.i18n.t('marketplace.chests.student.confirmedPrizePending'),
          );
        }
      },
      error: () => {
        this.tracking.set(false);
        this.toast.info(
          this.i18n.t('marketplace.chests.student.confirmedTitle'),
          this.i18n.t('marketplace.chests.student.confirmedPrizePending'),
        );
      },
    });
  }

  onRouletteStopped(winner: OrderChestReward | ChestStudentPrize): void {
    // Clearing the round keeps a re-created roulette from spinning the same winner again.
    this.round.set(null);
    this.spinning.set(false);
    const prize = winner as OrderChestReward;
    this.wonPrize.set(prize);

    const prizeName = this.wonPrizeLabel(prize);
    const rarityLabel = this.i18n.t(`marketplace.chests.rarity.${prize.rarity}`);
    const won = this.lifeNotCredited()
      ? this.i18n.t('marketplace.chests.student.lifeNotCredited', { name: prizeName })
      : this.i18n.t('marketplace.chests.student.announcementWon', {
          name: prizeName,
          rarity: rarityLabel,
        });
    this.announcement.set(
      this.wonCoins()
        ? `${won} ${this.i18n.t('marketplace.chests.student.coinsCreditedSoon')}`
        : won,
    );
    if (!this.lifeNotCredited()) {
      this.walletFlight.fly({
        kind: this.prizeKind(prize),
        tier: prize.iconShape ?? 1,
        variant: this.prizeIconVariant(prize.iconVariant),
      });
    }

    this.headerData.reloadAccount();
    this.chestsResource.reload();
    if (this.wonCoins()) {
      this.reloadUntilCoinsCredited(prize.coinAmount ?? 0);
    }
  }

  /**
   * Reads the account again at {@link CHEST_COINS_CREDIT_RELOADS_MS} until the balance shows the
   * coins: the chest price charged and `coinAmount` credited on the balance before the opening.
   */
  private reloadUntilCoinsCredited(coinAmount: number): void {
    this.cancelCreditReloads();
    const price = this.selected()?.coinPrice ?? 0;
    const credited = this.balanceAtOpen - price + coinAmount;
    this.coinsCreditTarget.set(credited);
    const reloads = CHEST_COINS_CREDIT_RELOADS_MS.map(delay =>
      setTimeout(() => {
        if (this.balance() >= credited) {
          this.cancelCreditReloads();
          return;
        }
        this.headerData.reloadAccount();
      }, delay),
    );
    // After the last read has had time to answer: if the coins are still missing, say so.
    const deadline = setTimeout(() => {
      this.coinsCreditDeadlinePassed.set(true);
      if (this.coinsCreditLate()) {
        this.announcement.set(this.i18n.t('marketplace.chests.student.coinsCreditLate'));
      }
    }, CHEST_COINS_CREDIT_LATE_MS);
    this.creditReloads = [...reloads, deadline];
  }

  private cancelCreditReloads(): void {
    this.creditReloads.forEach(timer => clearTimeout(timer));
    this.creditReloads = [];
  }

  /** Forgets the coins awaited from the previous opening. */
  private resetCoinsCredit(): void {
    this.cancelCreditReloads();
    this.coinsCreditTarget.set(null);
    this.coinsCreditDeadlinePassed.set(false);
  }

  onPageChange(p: number): void {
    this.page.set(p);
  }

  protected chestBestRarity(chest: ChestStudentView): ChestRarity {
    return bestPrizeRarity(chest.prizes);
  }

  protected chestTone(chest: ChestStudentView): Tone {
    return chestRarityTone(this.chestBestRarity(chest));
  }

  protected chestBadgeStyle(chest: ChestStudentView): Record<string, string> {
    return chestRarityBadgeStyle(this.chestBestRarity(chest));
  }

  protected prizeRarityClass(rarity: ChestRarity): string {
    return chestRarityClass(rarity);
  }

  /** Sprite of a drawn prize: a coin for a coins prize, its item type's otherwise. */
  protected prizeKind(prize: OrderChestReward): ItemKind {
    return chestPrizeKind(prize);
  }

  /** Name of a drawn prize in the active language; coins are named by their amount. */
  protected wonPrizeLabel(prize: OrderChestReward): string {
    return chestPrizeLabel(prize, prize.rewardName ?? '', this.i18n);
  }

  protected prizeIconVariant(v?: string | null): ItemIconVariant {
    return (v as ItemIconVariant) || 'default';
  }

  protected sortedPrizes(prizes: readonly ChestStudentPrize[]): readonly ChestStudentPrize[] {
    return [...prizes].sort((a, b) => compareRarity(b.rarity, a.rarity));
  }
}
