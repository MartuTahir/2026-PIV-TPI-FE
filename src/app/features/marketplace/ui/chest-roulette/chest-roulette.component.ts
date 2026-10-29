import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { GenericItemIcon, ItemIconVariant, ItemKind } from '@2026-p4-fe/ui';

import { ItemType } from '../../data-access/catalog-manage.models';
import { ChestRarity, ChestStudentPrize, OrderChestReward } from '../../data-access/chest.models';
import { chestRarityClass } from '../chest-rarity/chest-rarity';

export interface ChestSpinRound {
  readonly winner: OrderChestReward | ChestStudentPrize;
  readonly nonce: number;
}

export interface RouletteTile {
  readonly name: string;
  readonly rarity: ChestRarity;
  readonly itemType: ItemType;
  readonly iconShape?: number | null;
  readonly iconVariant?: string | null;
}

export const ROULETTE_TILES = 60;
export const ROULETTE_WINNER_INDEX = 50;
export const ROULETTE_TILE_WIDTH = 160;
export const ROULETTE_TILE_GAP = 8;
export const ROULETTE_SPIN_DURATION_MS = 5000;

const ITEM_TYPE_KINDS: Record<ItemType, ItemKind> = {
  SHIELD: 'shield',
  BOOST_XP: 'xp-boost',
  BOOST_COINS: 'coins-boost',
  LIFE: 'heart',
};

function toRouletteTile(prize: ChestStudentPrize | OrderChestReward): RouletteTile {
  return {
    name: 'rewardName' in prize ? prize.rewardName : prize.name,
    rarity: prize.rarity,
    itemType: prize.itemType,
    iconShape: prize.iconShape,
    iconVariant: prize.iconVariant,
  };
}

/**
 * Keydrop-style horizontal prize roulette for chest openings.
 * Displays a strip of potential prizes and slides to decelerate exactly on the winning prize.
 * Respects `prefers-reduced-motion` by skipping the animation directly to the result.
 */
@Component({
  selector: 'app-chest-roulette',
  imports: [GenericItemIcon],
  template: `
    <div #track class="roulette" [class.spinning]="spinning()">
      <span class="marker" aria-hidden="true"></span>
      <ol
        class="strip"
        aria-hidden="true"
        [style.transform]="'translateX(' + offset() + 'px)'"
        [style.transition]="animate() ? transition : 'none'"
        (transitionend)="finish()"
      >
        @for (tile of tiles(); track $index) {
          <li [class]="'tile ' + rarityClass(tile.rarity)">
            <generic-item-icon
              [kind]="itemKind(tile.itemType)"
              [tier]="tile.iconShape ?? 1"
              [variant]="iconVariant(tile.iconVariant)"
              [size]="64"
            />
            <span class="tile-name" [title]="tile.name">{{ tile.name }}</span>
          </li>
        }
      </ol>
    </div>
  `,
  styleUrl: './chest-roulette.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChestRouletteComponent {
  private readonly track = viewChild.required<ElementRef<HTMLElement>>('track');

  readonly prizes = input.required<readonly ChestStudentPrize[]>();
  readonly round = input<ChestSpinRound | null>(null);
  readonly stopped = output<OrderChestReward | ChestStudentPrize>();

  protected readonly transition = `transform ${ROULETTE_SPIN_DURATION_MS}ms cubic-bezier(0.08, 0.6, 0.12, 1)`;
  protected readonly tiles = signal<readonly RouletteTile[]>([]);
  protected readonly offset = signal(0);
  protected readonly animate = signal(false);
  protected readonly spinning = signal(false);

  private readonly activeWinner = computed(() => this.round()?.winner ?? null);

  constructor() {
    effect(() => {
      const prizes = this.prizes();
      untracked(() => {
        this.animate.set(false);
        this.offset.set(0);
        this.tiles.set(this.buildStrip(prizes));
      });
    });

    effect(() => {
      const round = this.round();
      if (!round) return;
      untracked(() => this.spin(round.winner));
    });
  }

  protected finish(): void {
    if (!this.spinning()) return;
    this.spinning.set(false);
    this.animate.set(false);
    const winner = this.activeWinner();
    if (winner) {
      this.stopped.emit(winner);
    }
  }

  protected rarityClass(rarity: ChestRarity): string {
    return chestRarityClass(rarity);
  }

  protected itemKind(type: ItemType): ItemKind {
    return ITEM_TYPE_KINDS[type] ?? 'shield';
  }

  protected iconVariant(v?: string | null): ItemIconVariant {
    return (v as ItemIconVariant) || 'default';
  }

  private spin(winner: OrderChestReward | ChestStudentPrize): void {
    const prizes = this.prizes();
    const strip = this.buildStrip(prizes);
    const winningTile = toRouletteTile(winner);

    const fullStrip = strip.map((tile, index) =>
      index === ROULETTE_WINNER_INDEX ? winningTile : tile,
    );
    this.tiles.set(fullStrip);
    this.animate.set(false);
    this.offset.set(0);
    this.spinning.set(true);

    const width = this.track().nativeElement.clientWidth || 800;
    const target = -(
      ROULETTE_WINNER_INDEX * (ROULETTE_TILE_WIDTH + ROULETTE_TILE_GAP) +
      ROULETTE_TILE_WIDTH / 2 -
      width / 2
    );

    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      this.offset.set(target);
      this.finish();
      return;
    }

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        this.animate.set(true);
        this.offset.set(target);
      });
    });
  }

  private buildStrip(prizes: readonly ChestStudentPrize[]): RouletteTile[] {
    if (prizes.length === 0) return [];
    return Array.from({ length: ROULETTE_TILES }, (_, index) => {
      const prize = prizes[index % prizes.length];
      return toRouletteTile(prize);
    });
  }
}
