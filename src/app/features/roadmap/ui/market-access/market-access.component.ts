import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericButton } from '@2026-p4-fe/ui';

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
  imports: [GenericButton, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <aside class="market-access" aria-live="polite">
      <span class="market-access-icon" aria-hidden="true">🏪</span>
      <p class="market-access-hint">
        {{ 'market.pressAction' | t }}
        <kbd class="market-access-key">E</kbd>
        {{ mode() === 'enter-shop' ? ('market.enterShop' | t) : ('market.openMarket' | t) }}
      </p>
      <generic-button variant="primary" size="sm" class="market-access-cta" (click)="onActivate()">
        {{ mode() === 'enter-shop' ? ('market.enterCta' | t) : ('market.openCta' | t) }}
      </generic-button>
    </aside>
  `,
  styles: `
    .market-access {
      position: absolute;
      bottom: 1.5rem;
      left: 50%;
      z-index: 30;
      display: flex;
      align-items: center;
      gap: var(--space-3);
      padding: var(--space-3) var(--space-4);
      border: 1px solid color-mix(in srgb, var(--accent-primary-fill) 40%, transparent);
      border-radius: var(--radius-card);
      background: var(--tpi-surface);
      box-shadow: var(--shadow-card);
      color: var(--tpi-text);
      transform: translateX(-50%);
    }

    .market-access-icon {
      font-size: var(--fs-h1);
    }

    .market-access-hint {
      margin: 0;
      font-size: var(--fs-small);
    }

    .market-access-key {
      padding: var(--space-1) var(--space-2);
      border: 1px solid var(--accent-primary);
      border-radius: var(--radius-control);
      font-family: var(--font-ui);
      color: var(--accent-primary);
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
