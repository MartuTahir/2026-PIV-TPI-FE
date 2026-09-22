import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericBadge } from '@2026-p4-fe/ui';

/** Merchant of the dungeon shop: floating dialog and the "talk" prompt near the counter. */
@Component({
  selector: 'app-shop-vendor',
  imports: [GenericBadge],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="vendor">
      <div class="vendor-card">
        <div class="vendor-row">
          <div class="vendor-avatar">🧕</div>
          <div class="vendor-body">
            <div class="vendor-head">
              <span class="vendor-name title-font">MERCADER BRAN</span>
              <generic-badge tone="gold" size="sm">EN EL MOSTRADOR</generic-badge>
            </div>
            <p class="vendor-quote">"{{ message() }}"</p>
          </div>
        </div>
      </div>
    </div>

    @if (prompt()) {
      <aside class="talk">
        <button type="button" class="talk-btn" (click)="talk.emit()">
          <span class="talk-icon">💬</span>
          <span>Hablar con Mercader Bran [E / Espacio]</span>
        </button>
      </aside>
    }
  `,
  styles: `
    .vendor {
      position: absolute;
      top: 5rem;
      left: 1rem;
      z-index: 20;
      max-width: 20rem;
      pointer-events: auto;
    }
    .vendor-card {
      position: relative;
      padding: 0.75rem;
      border: 2px solid rgb(245 158 11 / 60%);
      border-radius: 1rem;
      background: rgb(28 18 46 / 90%);
      backdrop-filter: blur(12px);
      box-shadow: 0 25px 50px -12px rgb(0 0 0 / 50%);
      color: #fff;
    }
    .vendor-row {
      display: flex;
      align-items: flex-start;
      gap: 0.75rem;
    }
    .vendor-avatar {
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      width: 2.5rem;
      height: 2.5rem;
      border: 1px solid rgb(251 191 36 / 60%);
      border-radius: 0.75rem;
      background: rgb(69 26 3 / 80%);
      font-size: 1.25rem;
    }
    .vendor-body {
      flex: 1;
      min-width: 0;
    }
    .vendor-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.25rem;
    }
    .vendor-name {
      font-size: 0.75rem;
      font-weight: 700;
      letter-spacing: 0.025em;
      color: #fcd34d;
    }
    .vendor-quote {
      margin-top: 0.25rem;
      font-size: 11px;
      font-style: italic;
      line-height: 1.4;
      color: #e5e7eb;
    }
    .talk {
      position: absolute;
      bottom: 5rem;
      left: 50%;
      z-index: 30;
      translate: -50% 0;
      pointer-events: auto;
      animation: talk-bounce 1s infinite;
    }
    @keyframes talk-bounce {
      0%,
      100% {
        transform: translateY(-25%);
      }
      50% {
        transform: none;
      }
    }
    .talk-btn {
      display: flex;
      align-items: center;
      gap: 0.625rem;
      padding: 0.625rem 1.25rem;
      border: 2px solid #fef08a;
      border-radius: 9999px;
      background: linear-gradient(90deg, #f59e0b, #eab308);
      box-shadow: 0 25px 50px -12px rgb(0 0 0 / 50%);
      color: #020617;
      font-size: 0.75rem;
      font-weight: 800;
      cursor: pointer;
      transition: transform 0.15s;
    }
    .talk-btn:active {
      transform: scale(0.95);
    }
    .talk-icon {
      font-size: 1rem;
    }
    @media (min-width: 640px) {
      .vendor {
        top: 6rem;
        left: 1.5rem;
        max-width: 24rem;
      }
      .vendor-card {
        padding: 0.875rem;
      }
      .vendor-quote {
        font-size: 0.75rem;
      }
    }
  `,
})
export class ShopVendorComponent {
  readonly message = input.required<string>();
  /** Shows the "talk to the merchant" prompt. */
  readonly prompt = input(false);
  readonly talk = output<void>();
}
