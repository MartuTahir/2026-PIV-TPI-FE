import { ChangeDetectionStrategy, Component, output } from '@angular/core';

import { GenericBadge, GenericButton } from '@2026-p4-fe/ui';

/** Prompt shown next to the market of the hexagonal world: press E (or the button) to enter the shop. */
@Component({
  selector: 'app-shop-banner',
  imports: [GenericBadge, GenericButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <aside class="shop-banner" aria-live="polite">
      <span class="shop-icon">🏪</span>
      <div>
        <div class="shop-head">
          <h2 class="shop-title title-font">Mercado del Calabozo</h2>
          <generic-badge tone="gold" size="sm">ABIERTO</generic-badge>
        </div>
        <p class="shop-hint">
          Pulsa
          <kbd class="shop-key">E</kbd>
          o pulsa para entrar al bazar 3D
        </p>
      </div>
      <generic-button variant="gold" size="sm" class="shop-enter" (click)="enter.emit()">
        Entrar 🚪
      </generic-button>
    </aside>
  `,
  styles: `
    .shop-banner {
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
      animation: shop-bounce 1s infinite;
    }
    @keyframes shop-bounce {
      0%,
      100% {
        bottom: 5.25rem;
      }
      50% {
        bottom: 5rem;
      }
    }
    .shop-icon {
      font-size: 1.875rem;
    }
    .shop-head {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .shop-title {
      font-size: 0.75rem;
      font-weight: 700;
      letter-spacing: 0.025em;
      color: #fcd34d;
    }
    .shop-hint {
      margin-top: 0.125rem;
      font-size: 10px;
      color: #d1d5db;
    }
    .shop-key {
      padding: 0 0.375rem;
      border: 1px solid rgb(251 191 36 / 0.5);
      border-radius: 0.25rem;
      background: rgb(245 158 11 / 0.2);
      font:
        700 0.75rem ui-monospace,
        monospace;
      color: #fcd34d;
    }
    .shop-enter {
      margin-left: 0.5rem;
    }
    @media (min-width: 640px) {
      .shop-title {
        font-size: 0.875rem;
      }
    }
  `,
})
export class ShopBannerComponent {
  readonly enter = output<void>();
}
