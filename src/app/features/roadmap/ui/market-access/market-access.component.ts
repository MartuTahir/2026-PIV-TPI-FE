import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericBadge, GenericButton } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

/** Which action the banner forwards: the in-world shop entrance or the Market screen. */
export type MarketAccessMode = 'enter-shop' | 'open-market';

/**
 * Prompt shown for the market of the hexagonal world. It forwards the action the
 * consumer selects through {@link MarketAccessMode}: at the world entrance it
 * emits `enterShop` (opens the 3D shop interior), inside the interior it emits
 * `openMarket` (navigates to the real Market, which owns all commerce per acta
 * Roadmap <-> Accounting v1, section 2). The component never decides, holds no
 * commerce state and never sells locally.
 */
@Component({
  selector: 'app-market-access',
  imports: [GenericBadge, GenericButton, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <aside class="market-access" aria-live="polite" [class.reduced-motion]="reducedMotion">
      <span class="market-access-icon" aria-hidden="true">🏪</span>
      <div>
        <div class="market-access-head">
          <h2 class="market-access-title title-font">{{ 'market.title' | t }}</h2>
          <generic-badge tone="gold" size="sm">{{ 'market.open' | t }}</generic-badge>
        </div>
        <p class="market-access-hint">
          {{ 'market.pressAction' | t }}
          <kbd class="market-access-key">E</kbd>
          {{ mode() === 'enter-shop' ? ('market.enterShop' | t) : ('market.openMarket' | t) }}
        </p>
      </div>
      <generic-button variant="gold" size="sm" class="market-access-cta" (click)="onActivate()">
        {{ mode() === 'enter-shop' ? ('market.enterCta' | t) : ('market.openCta' | t) }}
      </generic-button>
    </aside>
  `,
  styles: `
    .market-access {
      position: absolute;
      bottom: 5rem;
      left: 50%;
      z-index: 30;
      display: flex;
      align-items: center;
      gap: 0.875rem;
      padding: 0.875rem 1.25rem;
      border: 2px solid rgb(251 191 36 / 0.8);
      border-radius: 1rem;
      background: rgb(28 30 43 / 0.95);
      backdrop-filter: blur(12px);
      box-shadow: 0 25px 50px -12px rgb(0 0 0 / 0.5);
      color: #fff;
      transform: translateX(-50%);
      animation: market-access-bounce 1s infinite;
    }
    /* Bounces with a transform so it never triggers layout. Each step repeats the
       horizontal centering of .market-access, which the animation would otherwise replace. */
    @keyframes market-access-bounce {
      0%,
      100% {
        transform: translate(-50%, -0.25rem);
      }
      50% {
        transform: translate(-50%, 0);
      }
    }
    /* The global reduced-motion baseline cannot override the animation shorthand above
       (WCAG 2.2.2 / 2.3.3). The prompt stays centred through its base transform. */
    @media (prefers-reduced-motion: reduce) {
      .market-access {
        animation: none;
      }
    }
    .market-access.reduced-motion {
      animation: none;
    }
    .market-access-icon {
      font-size: 1.875rem;
    }
    .market-access-head {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .market-access-title {
      font-size: 0.75rem;
      font-weight: 700;
      letter-spacing: 0.025em;
      color: #fcd34d;
    }
    .market-access-hint {
      margin-top: 0.125rem;
      font-size: 10px;
      color: #d1d5db;
    }
    .market-access-key {
      padding: 0 0.375rem;
      border: 1px solid rgb(251 191 36 / 0.5);
      border-radius: 0.25rem;
      background: rgb(245 158 11 / 0.2);
      font:
        700 0.75rem ui-monospace,
        monospace;
      color: #fcd34d;
    }
    .market-access-cta {
      margin-left: 0.5rem;
    }
    @media (min-width: 640px) {
      .market-access-title {
        font-size: 0.875rem;
      }
    }
  `,
})
export class MarketAccessComponent {
  /** World entrance (`enter-shop`) or prompt inside the shop (`open-market`). */
  readonly mode = input.required<MarketAccessMode>();

  /** Asks the page to open the 3D shop interior. */
  readonly enterShop = output<void>();

  /** Asks the page to open the Market screen; the banner itself holds no state. */
  readonly openMarket = output<void>();

  protected onActivate(): void {
    if (this.mode() === 'enter-shop') this.enterShop.emit();
    else this.openMarket.emit();
  }

  protected readonly reducedMotion = prefersReducedMotion();
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  } catch {
    return false;
  }
}
