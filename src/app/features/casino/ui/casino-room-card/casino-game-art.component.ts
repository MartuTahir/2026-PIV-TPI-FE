import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { CasinoGame } from '../../data-access/casino.models';

/**
 * Decorative game illustration for a casino room card (roulette wheel, blackjack French cards, or
 * truco Spanish cards). Styled purely through UI-kit CSS tokens so it adapts to light and dark
 * themes without hardcoded colours; always `aria-hidden` because the card carries the game badge.
 */
@Component({
  selector: 'app-casino-game-art',
  template: `
    <div class="emblem" [attr.data-game]="game()" aria-hidden="true">
      @switch (game()) {
        @case ('ROULETTE') {
          <!-- ui-review: game-specific roulette wheel illustration not in @2026-p4-fe/ui -->
          <svg class="art" viewBox="0 0 64 64" fill="none">
            <circle cx="32" cy="32" r="27" class="rim" />
            <circle cx="32" cy="32" r="22" class="track" />
            <path d="M32 10 A22 22 0 0 1 47.6 16.4 L32 32 Z" class="wedge-green" />
            <path d="M47.6 16.4 A22 22 0 0 1 54 32 L32 32 Z" class="wedge-red" />
            <path d="M54 32 A22 22 0 0 1 47.6 47.6 L32 32 Z" class="wedge-dark" />
            <path d="M47.6 47.6 A22 22 0 0 1 32 54 L32 32 Z" class="wedge-red" />
            <path d="M32 54 A22 22 0 0 1 16.4 47.6 L32 32 Z" class="wedge-dark" />
            <path d="M16.4 47.6 A22 22 0 0 1 10 32 L32 32 Z" class="wedge-red" />
            <path d="M10 32 A22 22 0 0 1 16.4 16.4 L32 32 Z" class="wedge-dark" />
            <path d="M16.4 16.4 A22 22 0 0 1 32 10 L32 32 Z" class="wedge-red" />
            <circle cx="32" cy="32" r="11" class="inner-ring" />
            <line x1="32" y1="21" x2="32" y2="43" class="spoke" />
            <line x1="21" y1="32" x2="43" y2="32" class="spoke" />
            <circle cx="32" cy="32" r="4.5" class="hub" />
            <circle cx="44" cy="18" r="3" class="ball" />
          </svg>
        }
        @case ('BLACKJACK') {
          <!-- ui-review: game-specific blackjack cards illustration not in @2026-p4-fe/ui -->
          <svg class="art" viewBox="0 0 64 64" fill="none">
            <g transform="rotate(-11 24 34)">
              <rect x="9" y="12" width="28" height="39" rx="4.5" class="card-back" />
              <path d="M23 23 L29 31.5 L23 40 L17 31.5 Z" class="suit-red" />
              <circle cx="15" cy="18.5" r="2" class="suit-red" />
            </g>
            <g transform="rotate(8 38 33)">
              <rect x="25" y="11" width="28" height="39" rx="4.5" class="card-front" />
              <path
                d="M39 20 C35.5 25.5 31.5 28.5 31.5 32.5 C31.5 35.2 33.5 37 35.8 37 C37.2 37 38.2 36.2 39 35.2 C39.8 36.2 40.8 37 42.2 37 C44.5 37 46.5 35.2 46.5 32.5 C46.5 28.5 42.5 25.5 39 20 Z"
                class="suit-ink"
              />
              <path d="M39 34.5 L35.8 41.5 L42.2 41.5 Z" class="suit-ink" />
              <circle cx="31" cy="17.5" r="2" class="suit-ink" />
            </g>
            <circle cx="51" cy="49" r="7.5" class="chip-outer" />
            <circle cx="51" cy="49" r="4" class="chip-inner" />
          </svg>
        }
        @case ('TRUCO') {
          <!-- ui-review: game-specific truco Spanish cards illustration not in @2026-p4-fe/ui -->
          <svg class="art" viewBox="0 0 64 64" fill="none">
            <g transform="rotate(-11 24 34)">
              <rect x="9" y="12" width="28" height="39" rx="4.5" class="card-back" />
              <rect x="12.5" y="15.5" width="21" height="32" rx="2" class="spanish-frame" />
              <circle cx="23" cy="31.5" r="6.5" class="oro-fill" />
              <circle cx="23" cy="31.5" r="3" class="oro-core" />
            </g>
            <g transform="rotate(8 38 33)">
              <rect x="25" y="11" width="28" height="39" rx="4.5" class="card-front" />
              <rect x="28.5" y="14.5" width="21" height="32" rx="2" class="spanish-frame" />
              <path d="M39 18 L41.8 23.5 L41 36.5 L37 36.5 L36.2 23.5 Z" class="sword-blade" />
              <rect x="33" y="36" width="12" height="2.8" rx="1.2" class="sword-hilt" />
              <rect x="37.6" y="38.5" width="2.8" height="4.8" rx="1" class="sword-hilt" />
              <circle cx="39" cy="44" r="2" class="sword-hilt" />
            </g>
          </svg>
        }
      }
    </div>
  `,
  styleUrl: './casino-game-art.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CasinoGameArtComponent {
  readonly game = input.required<CasinoGame>();
}
