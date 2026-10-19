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
    <aside class="market-access" aria-live="polite">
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
      border: 1px solid color-mix(in srgb, var(--accent-primary-fill) 40%, transparent);
      border-radius: var(--radius-card);
      background: var(--tpi-surface);
      box-shadow: var(--shadow-card);
      color: var(--tpi-text, var(--text-primary));
      transform: translateX(-50%);
    }
    }
    .market-access-head {
      display: flex;
      align-items: center;
      gap: var(--space-2);
    }
    .market-access-title {
      font-size: 0.75rem;
      font-weight: 700;
      letter-spacing: 0.025em;
      color: var(--tpi-warning, var(--color-accent));
    }
    .market-access-hint {
      margin-top: 0.125rem;
      font-size: 0.75rem;
      color: var(--tpi-text-secondary, var(--text-secondary));
    }
    .market-access-key {
      padding: 0 0.375rem;
      border: 1px solid color-mix(in srgb, var(--tpi-warning, var(--color-accent)) 50%, transparent);
      border-radius: 0.25rem;
      background: color-mix(in srgb, var(--tpi-warning, var(--color-accent)) 20%, transparent);
      font-family: var(--font-ui);
      font-size: 0.75rem;
      font-weight: 700;
      color: var(--tpi-warning, var(--color-accent));
    }
    .market-access-cta {
      margin-left: var(--space-2);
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
}
