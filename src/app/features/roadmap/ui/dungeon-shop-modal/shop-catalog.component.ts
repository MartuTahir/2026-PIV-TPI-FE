import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericBadge, GenericButton } from '@2026-p4-fe/ui';

import type { ShopPropItem } from './dungeon-shop-modal.component';

/** Shelf of the dungeon shop and the detail of the selected item. */
@Component({
  selector: 'app-shop-catalog',
  imports: [GenericBadge, GenericButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (selected(); as sel) {
      <div class="detail">
        <div class="detail-card">
          <div class="detail-head">
            <div class="detail-title">
              <span class="detail-emoji">{{ sel.emoji }}</span>
              <div>
                <h3 class="detail-name title-font">{{ sel.name }}</h3>
                <generic-badge tone="gold" size="sm">{{ sel.type }}</generic-badge>
              </div>
            </div>
            <generic-button variant="ghost" size="sm" (click)="clear.emit()">✕</generic-button>
          </div>

          <p class="detail-desc">{{ sel.desc }}</p>

          <div class="detail-foot">
            <span class="detail-price">🪙 {{ sel.price }} Monedas</span>

            @if (isBought(sel.id)) {
              <span class="owned-tag">✅ Ya lo tienes</span>
            } @else {
              <generic-button
                variant="gold"
                size="sm"
                [disabled]="coins() < sel.price"
                (click)="buy.emit(sel)"
              >
                Comprar 🛒
              </generic-button>
            }
          </div>
        </div>
      </div>
    }

    @if (open()) {
      <footer class="catalog">
        <div class="catalog-col">
          <div class="catalog-head">
            <span>ARTÍCULOS A LA VENTA</span>
            <button type="button" class="catalog-hide" (click)="hide.emit()">
              ✕ Ocultar lista [Esc]
            </button>
          </div>

          <div class="catalog-shelf">
            @for (item of items(); track item.id) {
              <button
                type="button"
                class="item"
                [class.item-on]="selected()?.id === item.id"
                [class.item-owned]="isBought(item.id)"
                [title]="item.name + ' (' + item.price + ' monedas)'"
                (click)="pick.emit(item)"
                (mouseenter)="hover.emit(item)"
                (mouseleave)="leave.emit()"
              >
                <span class="item-emoji">{{ item.emoji }}</span>

                @if (isBought(item.id)) {
                  <span class="item-check">✓</span>
                } @else {
                  <span class="item-price">{{ item.price }}</span>
                }
              </button>
            }
          </div>
        </div>
      </footer>
    }
  `,
  styles: `
    .detail {
      position: absolute;
      bottom: 7rem;
      left: 50%;
      z-index: 30;
      width: 20rem;
      translate: -50% 0;
      pointer-events: auto;
    }
    .detail-card {
      padding: 1rem;
      border: 2px solid rgb(251 191 36 / 80%);
      border-radius: 1rem;
      background: rgb(28 18 46 / 95%);
      backdrop-filter: blur(12px);
      box-shadow: 0 25px 50px -12px rgb(0 0 0 / 50%);
      color: #fff;
    }
    .detail-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 0.5rem;
      margin-bottom: 0.5rem;
    }
    .detail-title {
      display: flex;
      align-items: center;
      gap: 0.625rem;
    }
    .detail-emoji {
      padding: 0.375rem;
      border: 1px solid rgb(255 255 255 / 10%);
      border-radius: 0.75rem;
      background: rgb(255 255 255 / 5%);
      font-size: 1.875rem;
    }
    .detail-name {
      font-size: 0.875rem;
      font-weight: 700;
      color: #fcd34d;
    }
    .detail-desc {
      margin-bottom: 0.75rem;
      font-size: 0.75rem;
      line-height: 1.6;
      color: #e5e7eb;
    }
    .detail-foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      padding-top: 0.5rem;
      border-top: 1px solid rgb(255 255 255 / 10%);
    }
    .detail-price {
      font:
        700 0.875rem ui-monospace,
        monospace;
      color: var(--accent-gold-fill);
    }
    .owned-tag {
      padding: 0.375rem 0.75rem;
      border-radius: 0.25rem;
      background: rgb(255 255 255 / 10%);
      font-size: 0.75rem;
      font-weight: 700;
      color: #86efac;
    }
    .catalog {
      position: absolute;
      bottom: 1rem;
      left: 50%;
      z-index: 20;
      translate: -50% 0;
      pointer-events: auto;
    }
    .catalog-col {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.5rem;
    }
    .catalog-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      width: 100%;
      padding-inline: 0.5rem;
      font:
        700 10px ui-monospace,
        monospace;
      color: rgb(252 211 77 / 80%);
    }
    .catalog-hide {
      padding: 0;
      border: 0;
      background: none;
      color: #9ca3af;
      text-decoration: underline;
      cursor: pointer;
    }
    .catalog-hide:hover {
      color: #fff;
    }
    .catalog-shelf {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.5rem;
      border: 2px solid rgb(202 164 98 / 60%);
      border-radius: 1rem;
      background: rgb(27 16 47 / 95%);
      backdrop-filter: blur(24px);
      box-shadow: 0 25px 50px -12px rgb(0 0 0 / 50%);
    }
    .item {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      width: 3rem;
      height: 3rem;
      border: 2px solid rgb(255 255 255 / 20%);
      border-radius: 0.75rem;
      background: rgb(255 255 255 / 5%);
      cursor: pointer;
      transition: all 0.2s;
    }
    .item:hover {
      border-color: #fbbf24;
      transform: scale(1.1);
    }
    .item-on {
      border-color: #fbbf24;
      background: rgb(245 158 11 / 20%);
    }
    .item-owned {
      border-color: rgb(16 185 129 / 60%);
      background: rgb(2 44 34 / 40%);
    }
    .item-emoji {
      font-size: 1.5rem;
      filter: drop-shadow(0 1px 2px rgb(0 0 0 / 30%));
      transition: transform 0.15s;
    }
    .item:hover .item-emoji {
      transform: scale(1.1);
    }
    .item-check {
      position: absolute;
      top: -0.25rem;
      right: -0.25rem;
      display: flex;
      align-items: center;
      justify-content: center;
      width: 1rem;
      height: 1rem;
      border-radius: 50%;
      background: #10b981;
      font-size: 9px;
      font-weight: 700;
      color: #020617;
    }
    .item-price {
      position: absolute;
      bottom: -0.25rem;
      padding: 0 0.25rem;
      border: 1px solid rgb(251 191 36 / 40%);
      border-radius: 0.25rem;
      background: rgb(0 0 0 / 80%);
      font:
        700 8px ui-monospace,
        monospace;
      color: #fcd34d;
    }
    @media (min-width: 640px) {
      .detail {
        bottom: 8rem;
        width: 24rem;
      }
      .catalog-shelf {
        gap: 0.75rem;
        padding: 0.625rem;
      }
      .item {
        width: 3.5rem;
        height: 3.5rem;
      }
      .item-emoji {
        font-size: 1.875rem;
      }
    }
  `,
})
export class ShopCatalogComponent {
  readonly items = input.required<readonly ShopPropItem[]>();
  readonly selected = input<ShopPropItem | null>(null);
  readonly owned = input.required<readonly string[]>();
  readonly coins = input(0);
  /** Shows the shelf (it opens only when talking to the merchant). */
  readonly open = input(false);

  readonly pick = output<ShopPropItem>();
  readonly hover = output<ShopPropItem>();
  readonly leave = output<void>();
  readonly hide = output<void>();
  readonly buy = output<ShopPropItem>();
  readonly clear = output<void>();

  protected isBought(id: string): boolean {
    return this.owned().includes(id);
  }
}
