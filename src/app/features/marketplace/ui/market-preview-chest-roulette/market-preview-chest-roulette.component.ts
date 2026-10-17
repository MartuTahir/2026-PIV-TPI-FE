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
import { GenericItemIcon } from '@2026-p4-fe/ui';

import { PreviewChestPrize } from '../../data-access/market-preview.models';

/** One spin: the prize already drawn, and a counter so the same prize can spin again. */
export interface ChestRound {
  readonly winner: PreviewChestPrize;
  readonly nonce: number;
}

const TILES = 60;
/** The winner sits near the end of the strip, so the spin crosses many prizes first. */
const WINNER_AT = 50;
const TILE_WIDTH = 160;
const TILE_GAP = 8;
const SPIN_MS = 5500;

/**
 * Horizontal prize strip, Keydrop style: a long row of prizes drawn by weight slides under a
 * fixed marker, slows down and stops on the prize the page already drew. Reduced motion skips
 * the slide. Emits the prize when it stops. Presentational: it never draws the result.
 */
@Component({
  selector: 'app-market-preview-chest-roulette',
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
        @for (prize of tiles(); track $index) {
          <li [class]="'tile rarity-' + prize.rarity.toLowerCase()">
            <generic-item-icon [kind]="prize.kind" [size]="64" />
            <span class="tile-name">{{ prize.name }}</span>
          </li>
        }
      </ol>
    </div>
  `,
  styleUrl: './market-preview-chest-roulette.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarketPreviewChestRouletteComponent {
  private readonly track = viewChild.required<ElementRef<HTMLElement>>('track');

  /** Prizes of the chest; the idle strip and the filler tiles come from them. */
  readonly prizes = input.required<readonly PreviewChestPrize[]>();
  /** A new round starts a spin that ends on its winner. */
  readonly round = input<ChestRound | null>(null);
  readonly stopped = output<PreviewChestPrize>();

  protected readonly transition = `transform ${SPIN_MS}ms cubic-bezier(0.08, 0.6, 0.12, 1)`;
  protected readonly tiles = signal<readonly PreviewChestPrize[]>([]);
  protected readonly offset = signal(0);
  protected readonly animate = signal(false);
  protected readonly spinning = signal(false);
  private readonly winner = computed(() => this.round()?.winner ?? null);

  constructor() {
    // A new chest shows a fresh idle strip.
    effect(() => {
      const prizes = this.prizes();
      untracked(() => {
        this.animate.set(false);
        this.offset.set(0);
        this.tiles.set(this.fill(prizes));
      });
    });
    // A new round lays the winner at WINNER_AT and slides it under the marker.
    effect(() => {
      const round = this.round();
      if (!round) return;
      untracked(() => this.spin(round.winner));
    });
  }

  protected finish(): void {
    if (!this.spinning()) return;
    this.spinning.set(false);
    const winner = this.winner();
    if (winner) this.stopped.emit(winner);
  }

  private spin(winner: PreviewChestPrize): void {
    const strip = this.fill(this.prizes());
    this.tiles.set(strip.map((prize, index) => (index === WINNER_AT ? winner : prize)));
    this.animate.set(false);
    this.offset.set(0);
    this.spinning.set(true);

    const width = this.track().nativeElement.clientWidth;
    // Land somewhere inside the winning tile, not always dead centre.
    const jitter = (Math.random() - 0.5) * (TILE_WIDTH * 0.6);
    const target = -(WINNER_AT * (TILE_WIDTH + TILE_GAP) + TILE_WIDTH / 2 - width / 2 + jitter);

    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.offset.set(target);
      this.finish();
      return;
    }
    // Two frames: the reset must paint before the transition starts.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        this.animate.set(true);
        this.offset.set(target);
      }),
    );
  }

  /** A strip of prizes drawn by weight, so rare ones show up as rarely as they win. */
  private fill(prizes: readonly PreviewChestPrize[]): PreviewChestPrize[] {
    const total = prizes.reduce((sum, prize) => sum + prize.weight, 0);
    return Array.from({ length: TILES }, () => {
      let roll = Math.random() * total;
      return prizes.find(prize => (roll -= prize.weight) < 0) ?? prizes[0];
    });
  }
}
