import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';

import { GenericBadge, GenericIcon, GenericItemIcon, GenericProgress, Tone } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

import {
  PREVIEW_COURSES,
  PREVIEW_AUCTIONS,
  PREVIEW_CHESTS,
  PREVIEW_GOALS,
  PreviewAuction,
  PreviewOfferType,
  PreviewRarity,
  PreviewGoal,
  PREVIEW_OFFERS,
  PreviewInventorySlot,
  PreviewOffer,
} from '../../data-access/market-preview.models';
import { MarketPreviewKpisComponent } from '../../ui/market-preview-kpis/market-preview-kpis.component';
import { MarketPreviewShopComponent } from '../../ui/market-preview-shop/market-preview-shop.component';
import { MarketPreviewSoonComponent } from '../../ui/market-preview-soon/market-preview-soon.component';
import { MarketPreviewHeaderComponent } from '../../ui/market-preview-header/market-preview-header.component';
import { goalTimeLeft } from '../../ui/market-preview-goal-card/market-preview-goal-card.component';
import { TYPE_TONES } from '../../ui/catalog-offer/catalog-offer-view';

const RARITY_TONES: Record<PreviewRarity, Tone> = {
  COMMON: 'neutral',
  RARE: 'primary',
  EPIC: 'danger',
  LEGENDARY: 'gold',
};

/** Public development preview with in-memory data and no backend calls. */
@Component({
  selector: 'app-market-preview-page',
  imports: [
    GenericBadge,
    GenericIcon,
    GenericItemIcon,
    GenericProgress,
    MarketPreviewHeaderComponent,
    TPipe,
    MarketPreviewKpisComponent,
    MarketPreviewShopComponent,
    MarketPreviewSoonComponent,
  ],
  template: `
    <div class="preview">
      <app-market-preview-header [courseId]="courseId()" section="showcase" [balance]="balance()" />

      <app-market-preview-kpis
        [lives]="lives()"
        [maxLives]="maxLives"
        [shields]="shields()"
        [items]="items()"
      />

      <div class="dashboard">
        <app-market-preview-shop
          class="shop-widget"
          [offers]="pageOffers()"
          [total]="shownOffers().length"
          [page]="page()"
          [balance]="balance()"
          (pageChange)="page.set($event)"
          (buy)="buy($event)"
        />
        <!-- The auction that closes first: what is on sale, its headline figure and the time left. -->
        <app-market-preview-soon
          icon="clock"
          [soon]="!nextAuction()"
          [heading]="'marketplace.preview.teasers.auction' | t"
          [description]="'marketplace.preview.auctionDescription' | t"
        >
          @if (nextAuction(); as auction) {
            <div [class]="'goal-teaser tone-' + toneOf(auction.type)">
              <div class="goal-art">
                <generic-item-icon [kind]="auction.kind" [size]="40" />
              </div>
              <div class="goal-text">
                <div class="goal-line">
                  <span class="goal-name">{{ auction.name }}</span>
                  <span class="goal-closes" [class.urgent]="auction.closesInHours <= 24">
                    <generic-icon name="clock" [size]="14" />
                    {{ timeLeft(auction.closesInHours) }}
                  </span>
                </div>
                <p class="figure">
                  @if (auctionFigure(auction); as figure) {
                    <span class="figure-label">
                      {{ 'marketplace.preview.teasers.figure.' + auction.mode | t }}
                    </span>
                    <span class="goal-percent tpi-num">
                      <generic-item-icon kind="coin" [size]="20" />
                      {{ figure }}
                    </span>
                  } @else {
                    <span class="hidden-figure">
                      <generic-icon name="eye" [size]="16" />
                      {{ 'marketplace.preview.teasers.figure.HIDDEN' | t }}
                    </span>
                  }
                </p>
                <p class="goal-meta">
                  {{ 'marketplace.preview.auctions.modes.' + auction.mode | t }} ·
                  {{ 'marketplace.preview.auctions.bidders' | t: { n: auction.bidders } }}
                </p>
              </div>
            </div>
          }
        </app-market-preview-soon>
        <!-- The community goal closest to its target, with just enough to decide to go give. -->
        <app-market-preview-soon
          icon="users"
          [soon]="!topGoal()"
          [heading]="'marketplace.preview.teasers.community' | t"
          [description]="'marketplace.preview.communityDescription' | t"
        >
          @if (topGoal(); as goal) {
            <div [class]="'goal-teaser tone-' + goalTone(goal)">
              <div class="goal-art">
                <generic-item-icon [kind]="goal.kind" [size]="40" />
              </div>
              <div class="goal-text">
                <div class="goal-line">
                  <span class="goal-name">{{ goal.name }}</span>
                  <span class="goal-percent tpi-num">{{ percentOf(goal) }}%</span>
                </div>
                <generic-progress
                  tone="gold"
                  [value]="goal.collected"
                  [max]="goal.target"
                  [label]="goalProgress(goal)"
                />
                <div class="goal-line goal-meta">
                  <span>
                    <generic-icon name="users" [size]="14" />
                    {{
                      'marketplace.preview.goals.contributorsCount' | t: { n: goal.contributors }
                    }}
                  </span>
                  <span class="goal-closes" [class.urgent]="goal.closesInHours <= 24">
                    <generic-icon name="clock" [size]="14" />
                    {{
                      'marketplace.preview.goals.closesIn'
                        | t: { time: timeLeft(goal.closesInHours) }
                    }}
                  </span>
                </div>
              </div>
            </div>
          }
        </app-market-preview-soon>
        <!-- Any chest, picked once per visit: its rarity, price and the best prize it can give. -->
        <app-market-preview-soon
          icon="key"
          [soon]="false"
          [heading]="'marketplace.preview.teasers.chest' | t"
          [description]="'marketplace.preview.chestsDescription' | t"
        >
          <div [class]="'goal-teaser rarity-' + featuredChest.rarity.toLowerCase()">
            <div class="goal-art">
              <generic-item-icon kind="chest" [size]="44" />
            </div>
            <div class="goal-text">
              <div class="goal-line">
                <span class="goal-name">{{ featuredChest.name }}</span>
                <span class="goal-percent tpi-num">
                  <generic-item-icon kind="coin" [size]="18" />
                  {{ featuredChest.price }}
                </span>
              </div>
              <generic-badge size="md" appearance="soft" [tone]="rarityTone(featuredChest.rarity)">
                {{ 'marketplace.preview.chests.rarity.' + featuredChest.rarity | t }}
              </generic-badge>
              <div class="goal-line goal-meta">
                <span>
                  {{ 'marketplace.preview.chests.bestPrize' | t: { name: bestPrize.name } }}
                </span>
              </div>
            </div>
          </div>
        </app-market-preview-soon>
      </div>
    </div>
  `,
  styleUrl: './market-preview-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarketPreviewPageComponent {
  private readonly i18n = inject(I18nPort);

  /** Query param `?course=`: the tabs bring the selected course back to the showcase. */
  readonly course = input<string>();

  protected readonly maxLives = 5;
  protected readonly courseId = signal(PREVIEW_COURSES[0].id);
  protected readonly balance = signal(PREVIEW_COURSES[0].balance);
  /** Open goal closest to its target: the one worth pushing over the line. */
  /** Open auction that closes first. */
  protected readonly nextAuction = computed(() =>
    [...PREVIEW_AUCTIONS].sort((a, b) => a.closesInHours - b.closesInHours).at(0),
  );
  /** Any chest, picked once per visit, and the rarest prize it can give. */
  protected readonly featuredChest =
    PREVIEW_CHESTS[Math.floor(Math.random() * PREVIEW_CHESTS.length)];
  protected readonly bestPrize = [...this.featuredChest.prizes].sort(
    (a, b) => a.weight - b.weight,
  )[0];
  protected readonly topGoal = computed(
    () =>
      [...PREVIEW_GOALS]
        .filter(goal => goal.collected < goal.target)
        .sort((a, b) => b.collected / b.target - a.collected / a.target)[0],
  );
  protected readonly lives = signal(PREVIEW_COURSES[0].lives);
  protected readonly page = signal(0);
  protected readonly pageSize = 6;
  protected readonly slots = signal<readonly PreviewInventorySlot[]>(
    Array.from({ length: 8 }, (_, index) => ({
      id: index + 1,
      offer: index === 0 ? PREVIEW_OFFERS[0] : index === 1 ? PREVIEW_OFFERS[2] : null,
    })),
  );
  protected readonly shownOffers = signal(PREVIEW_OFFERS);
  protected readonly pageOffers = computed(() =>
    this.shownOffers().slice(this.page() * this.pageSize, (this.page() + 1) * this.pageSize),
  );
  protected readonly items = computed(
    () => this.slots().filter(slot => slot.offer !== null).length,
  );
  protected readonly shields = computed(
    () => this.slots().filter(slot => slot.offer?.type === 'SHIELD').length,
  );

  protected timeLeft(hours: number): string {
    this.i18n.lang();
    return goalTimeLeft(this.i18n, hours);
  }

  protected percentOf(goal: PreviewGoal): number {
    return Math.round((goal.collected / goal.target) * 100);
  }

  protected toneOf(type: PreviewOfferType): string {
    return TYPE_TONES[type];
  }

  protected rarityTone(rarity: PreviewRarity): Tone {
    return RARITY_TONES[rarity];
  }

  /** Headline figure of an auction, or `null` when its bids are hidden. */
  protected auctionFigure(auction: PreviewAuction): number | null {
    if (auction.mode === 'BLIND' || auction.finalPhase) return null;
    if (auction.mode === 'DUTCH') return auction.dutch?.price ?? 0;
    if (auction.mode === 'UNITS') return auction.units?.cutoff ?? 0;
    return auction.bestBid ?? 0;
  }

  protected goalTone(goal: PreviewGoal): string {
    return TYPE_TONES[goal.type];
  }

  /** Coins so far, for the bar label; the percentage is shown big beside the name. */
  protected goalProgress(goal: PreviewGoal): string {
    this.i18n.lang();
    return this.i18n.t('marketplace.preview.goals.collectedOf', {
      collected: goal.collected,
      target: goal.target,
    });
  }

  constructor() {
    effect(() => {
      const id = this.course();
      if (id) untracked(() => this.changeCourse(id));
    });
  }

  protected changeCourse(id: string): void {
    const course = PREVIEW_COURSES.find(candidate => candidate.id === id);
    if (!course) return;

    this.courseId.set(course.id);
    this.balance.set(course.balance);
    this.lives.set(course.lives);
    this.page.set(0);
  }

  protected buy(offer: PreviewOffer): void {
    if (offer.price > this.balance()) return;
    if (offer.type !== 'LIFE' && this.slots().every(slot => slot.offer !== null)) return;

    this.balance.update(balance => balance - offer.price);
    if (offer.type === 'LIFE') {
      this.lives.update(lives => Math.min(this.maxLives, lives + 1));
    } else {
      const firstFree = this.slots().findIndex(slot => slot.offer === null);
      this.slots.update(slots =>
        slots.map((slot, index) => (index === firstFree ? { ...slot, offer } : slot)),
      );
    }
  }
}
