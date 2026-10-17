import { ChangeDetectionStrategy, Component, computed, effect, input, signal } from '@angular/core';
import {
  GenericBadge,
  GenericButton,
  GenericCard,
  GenericIcon,
  GenericItemIcon,
  GenericPagination,
  GenericProgress,
  Tone,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

import {
  PREVIEW_CHEST_HISTORY,
  PREVIEW_CHESTS,
  PREVIEW_COURSES,
  PreviewChest,
  PreviewChestPrize,
  PreviewRarity,
} from '../../data-access/market-preview.models';
import {
  ChestRound,
  MarketPreviewChestRouletteComponent,
} from '../../ui/market-preview-chest-roulette/market-preview-chest-roulette.component';
import { MarketPreviewHeaderComponent } from '../../ui/market-preview-header/market-preview-header.component';

/** Openings kept in the history column; older ones drop off so it never scrolls. */
const HISTORY_SIZE = 7;

const RARITY_TONES: Record<PreviewRarity, Tone> = {
  COMMON: 'neutral',
  RARE: 'primary',
  EPIC: 'danger',
  LEGENDARY: 'gold',
};
/** Bar colour of each rarity; the kit progress has no neutral tone, so common uses primary. */
const RARITY_BARS: Record<PreviewRarity, 'primary' | 'secondary' | 'gold' | 'danger'> = {
  COMMON: 'secondary',
  RARE: 'primary',
  EPIC: 'danger',
  LEGENDARY: 'gold',
};
const RARITY_ORDER: Record<PreviewRarity, number> = { LEGENDARY: 0, EPIC: 1, RARE: 2, COMMON: 3 };

/**
 * Development mock of the course chests, Keydrop style: pick a chest from the grid, then open it
 * on a prize strip that slows down and stops on what you won, with every prize and its chance
 * shown below. Coins and XP are prizes too. The latest openings stay on the left. Mock data only.
 */
@Component({
  selector: 'app-market-preview-chests-page',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCard,
    GenericIcon,
    GenericItemIcon,
    GenericPagination,
    GenericProgress,
    MarketPreviewChestRouletteComponent,
    MarketPreviewHeaderComponent,
    TPipe,
  ],
  template: `
    <div class="chests-page">
      <app-market-preview-header [courseId]="courseId()" section="chests" [balance]="balance()" />

      <div class="body">
        <aside class="history" aria-labelledby="chest-history-title">
          <h2 id="chest-history-title">{{ 'marketplace.preview.chests.history' | t }}</h2>
          <ul>
            @for (entry of history(); track $index) {
              <li [class]="'rarity-' + entry.prize.rarity.toLowerCase()" [title]="entry.chest">
                <generic-item-icon [kind]="entry.prize.kind" [size]="36" />
                <div class="entry-text">
                  <span class="entry-name">{{ entry.prize.name }}</span>
                  <span class="muted">
                    <b class="rarity-word">
                      {{ 'marketplace.preview.chests.rarity.' + entry.prize.rarity | t }}
                    </b>
                    ·
                    {{
                      entry.daysAgo === 0
                        ? ('marketplace.preview.chests.justNow' | t)
                        : ('marketplace.preview.goals.daysAgo' | t: { n: entry.daysAgo })
                    }}
                  </span>
                </div>
              </li>
            }
          </ul>
        </aside>

        @if (selected(); as chest) {
          <!-- One chest open: the strip, the result and everything it can give. -->
          <section class="open" aria-labelledby="open-chest-title">
            <div class="open-head">
              <generic-button
                variant="secondary"
                size="sm"
                [disabled]="spinning()"
                (click)="close()"
              >
                <generic-icon name="chevron" [size]="16" />
                {{ 'marketplace.preview.chests.back' | t }}
              </generic-button>
              <h2 id="open-chest-title">{{ chest.name }}</h2>
              <generic-badge size="md" appearance="soft" [tone]="tone(chest.rarity)">
                {{ 'marketplace.preview.chests.rarity.' + chest.rarity | t }}
              </generic-badge>
            </div>

            <app-market-preview-chest-roulette
              [prizes]="chest.prizes"
              [round]="round()"
              (stopped)="land($event)"
            />

            <div class="open-action">
              <p class="result" role="status">
                @if (won(); as prize) {
                  <span [class]="'won rarity-' + prize.rarity.toLowerCase()">
                    <generic-item-icon [kind]="prize.kind" [size]="28" />
                    {{ 'marketplace.preview.chests.youGot' | t: { name: prize.name } }}
                  </span>
                } @else if (spinning()) {
                  <span class="muted">{{ 'marketplace.preview.chests.spinning' | t }}</span>
                } @else if (chest.price > balance()) {
                  <span class="muted">
                    {{ 'marketplace.preview.chests.missing' | t: { n: chest.price - balance() } }}
                  </span>
                } @else {
                  <span class="muted">{{ 'marketplace.preview.chests.idleHint' | t }}</span>
                }
              </p>
              <generic-button
                variant="primary"
                size="lg"
                [disabled]="spinning() || chest.price > balance()"
                (click)="open(chest)"
              >
                {{
                  (won()
                    ? 'marketplace.preview.chests.openAgain'
                    : 'marketplace.preview.chests.open'
                  ) | t: { n: chest.price }
                }}
              </generic-button>
            </div>

            <div class="contents">
              <h3>{{ 'marketplace.preview.chests.contents' | t }}</h3>
              <ul>
                @for (prize of contents(); track prize.id) {
                  <li [class]="'prize rarity-' + prize.rarity.toLowerCase()">
                    <generic-item-icon [kind]="prize.kind" [size]="56" />
                    <div class="prize-text">
                      <div class="prize-line">
                        <span class="prize-name">{{ prize.name }}</span>
                        <span class="chance tpi-num">{{ prize.percent }}%</span>
                      </div>
                      <generic-badge size="md" appearance="soft" [tone]="tone(prize.rarity)">
                        {{ 'marketplace.preview.chests.rarity.' + prize.rarity | t }}
                      </generic-badge>
                      <generic-progress
                        size="sm"
                        [tone]="barTone(prize.rarity)"
                        [value]="prize.percent"
                        [max]="100"
                        [label]="'marketplace.preview.chests.chance' | t: { n: prize.percent }"
                      />
                    </div>
                  </li>
                }
              </ul>
            </div>
          </section>
        } @else {
          <!-- Every chest of the course: pick one to see it and open it. -->
          <section class="picker" [attr.aria-label]="'marketplace.preview.chests.title' | t">
            <div class="grid">
              @for (chest of pageChests(); track chest.id) {
                <generic-card
                  padding="md"
                  [class]="'chest-tile rarity-' + chest.rarity.toLowerCase()"
                >
                  <div class="tile-body">
                    <generic-badge size="md" appearance="soft" [tone]="tone(chest.rarity)">
                      {{ 'marketplace.preview.chests.rarity.' + chest.rarity | t }}
                    </generic-badge>
                    <generic-item-icon class="chest-art" kind="chest" [size]="96" />
                    <span class="chest-name">{{ chest.name }}</span>
                    <span class="price">
                      <generic-item-icon kind="coin" [size]="18" />
                      <span class="tpi-num">{{ chest.price }}</span>
                    </span>
                    <generic-button
                      variant="primary"
                      [ariaLabel]="'marketplace.preview.chests.pickAria' | t: { name: chest.name }"
                      (click)="select(chest)"
                    >
                      {{ 'marketplace.preview.chests.pick' | t }}
                    </generic-button>
                  </div>
                </generic-card>
              }
            </div>
            @if (chests.length > pageSize) {
              <generic-pagination
                [page]="currentPage()"
                [pageSize]="pageSize"
                [pageSizeOptions]="noPageSizeChoices"
                [total]="chests.length"
                [noun]="'marketplace.preview.chests.noun' | t"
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
          </section>
        }
      </div>
    </div>
  `,
  styleUrl: './market-preview-chests-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarketPreviewChestsPageComponent {
  /** Route param: the course whose chests these are. */
  readonly courseId = input<string>(PREVIEW_COURSES[0].id);

  protected readonly chests = PREVIEW_CHESTS;
  /** Six tiles fill the 3 x 2 grid at any height, so the picker never scrolls. */
  protected readonly pageSize = 6;
  protected readonly noPageSizeChoices: number[] = [];
  protected readonly page = signal(0);
  protected readonly currentPage = computed(() =>
    Math.min(this.page(), Math.ceil(this.chests.length / this.pageSize) - 1),
  );
  protected readonly pageChests = computed(() =>
    this.chests.slice(this.currentPage() * this.pageSize, (this.currentPage() + 1) * this.pageSize),
  );
  protected readonly selected = signal<PreviewChest | null>(null);
  protected readonly round = signal<ChestRound | null>(null);
  protected readonly spinning = signal(false);
  protected readonly won = signal<PreviewChestPrize | null>(null);
  private readonly coinDelta = signal(0);
  protected readonly history = signal(PREVIEW_CHEST_HISTORY.slice(0, HISTORY_SIZE));

  protected readonly balance = computed(
    () =>
      (PREVIEW_COURSES.find(course => course.id === this.courseId()) ?? PREVIEW_COURSES[0])
        .balance + this.coinDelta(),
  );

  /** The open chest's prizes, rarest first, each with its chance as a whole percentage. */
  protected readonly contents = computed(() => {
    const prizes = this.selected()?.prizes ?? [];
    const total = prizes.reduce((sum, prize) => sum + prize.weight, 0);
    return [...prizes]
      .sort((a, b) => RARITY_ORDER[a.rarity] - RARITY_ORDER[b.rarity])
      .map(prize => ({ ...prize, percent: Math.round((prize.weight / total) * 1000) / 10 }));
  });

  constructor() {
    // Another course starts over with its own coins.
    effect(() => {
      this.courseId();
      this.coinDelta.set(0);
      this.close();
      this.history.set(PREVIEW_CHEST_HISTORY.slice(0, HISTORY_SIZE));
    });
  }

  protected barTone(rarity: PreviewRarity): 'primary' | 'secondary' | 'gold' | 'danger' {
    return RARITY_BARS[rarity];
  }

  protected tone(rarity: PreviewRarity): Tone {
    return RARITY_TONES[rarity];
  }

  protected select(chest: PreviewChest): void {
    this.selected.set(chest);
    this.round.set(null);
    this.won.set(null);
  }

  protected close(): void {
    this.selected.set(null);
    this.round.set(null);
    this.won.set(null);
    this.spinning.set(false);
  }

  /** Pays, draws the prize by weight up front, then lets the strip land on it. */
  protected open(chest: PreviewChest): void {
    if (this.spinning() || chest.price > this.balance()) return;
    const total = chest.prizes.reduce((sum, prize) => sum + prize.weight, 0);
    let roll = Math.random() * total;
    const winner = chest.prizes.find(prize => (roll -= prize.weight) < 0) ?? chest.prizes[0];

    this.coinDelta.update(delta => delta - chest.price);
    this.won.set(null);
    this.spinning.set(true);
    this.round.set({ winner, nonce: (this.round()?.nonce ?? 0) + 1 });
  }

  /** The strip stopped: show the prize, credit coins, and log it on top of the history. */
  protected land(prize: PreviewChestPrize): void {
    this.spinning.set(false);
    this.won.set(prize);
    if (prize.reward === 'COINS') {
      this.coinDelta.update(delta => delta + Number.parseInt(prize.name, 10));
    }
    const chest = this.selected();
    this.history.update(history =>
      [{ chest: chest?.name ?? '', prize, daysAgo: 0 }, ...history].slice(0, HISTORY_SIZE),
    );
  }
}
