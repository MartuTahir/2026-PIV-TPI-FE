import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import {
  ArcadeTone,
  GenericBadge,
  GenericButton,
  GenericCard,
  GenericCoinCounter,
  GenericIcon,
  GenericIconName,
} from '@2026-p4-fe/ui';

import {
  MarketplaceOffer,
  isMarketplaceOfferAvailable,
} from '../../data-access/marketplace.models';
import { describeItemType } from '../../data-access/offer-effect.text';
import { PurchaseButtonComponent } from '../purchase-button/purchase-button.component';

const ITEM_ICONS: Readonly<Record<MarketplaceOffer['itemType'], GenericIconName>> = {
  SHIELD: 'lock',
  BOOST_XP: 'star',
  BOOST_COINS: 'coin',
  LIFE: 'heart',
};

const ITEM_TONES: Readonly<Record<MarketplaceOffer['itemType'], ArcadeTone>> = {
  SHIELD: 'cyan',
  BOOST_XP: 'magenta',
  BOOST_COINS: 'gold',
  LIFE: 'red',
};

@Component({
  selector: 'app-offer-card',
  standalone: true,
  host: {
    '[attr.data-tone]': 'cardTone()',
  },
  imports: [
    GenericBadge,
    GenericButton,
    GenericCard,
    GenericCoinCounter,
    GenericIcon,
    PurchaseButtonComponent,
  ],
  template: `
    <generic-card [tone]="cardTone()" padding="none" class="catalog-item-card">
      <div class="flip-shell" [class.is-flipped]="isFlipped()">
        <div class="flip-stage">
          <article
            #frontFace
            class="offer-face offer-face--front"
            [attr.data-tone]="cardTone()"
            [attr.aria-labelledby]="'offer-title-' + offer().id"
            [attr.aria-hidden]="isFlipped()"
            [attr.inert]="isFlipped() ? '' : null"
          >
            <div class="offer__art" aria-hidden="true">
              <span class="icon-frame">
                <generic-icon [name]="itemIcon()" [size]="42" />
                @if (offer().itemType === 'BOOST_COINS') {
                  <span class="coin-fallback" aria-hidden="true">C</span>
                }
              </span>
            </div>

            <div class="offer__body">
              <div class="offer__eyebrow">
                <generic-badge [tone]="cardTone()" appearance="solid" size="sm">
                  {{ categoryLabel() }}
                </generic-badge>
                <span class="stock" [class.stock--empty]="!isAvailable()">
                  {{ stockLabel() }}
                </span>
              </div>

              <h3 [id]="'offer-title-' + offer().id">{{ offer().name }}</h3>

              <p class="effect">
                <span class="effect__label">Efecto</span>
                {{ effectSummary() }}
              </p>

              <footer class="offer__footer">
                <generic-coin-counter [count]="offer().coinPrice" size="md" />

                <div class="actions">
                  <generic-button
                    class="catalog-action detail-action"
                    variant="ghost"
                    size="sm"
                    (click)="showDetails()"
                  >
                    Ver detalle
                  </generic-button>
                  <app-purchase-button
                    class="catalog-action"
                    [disabled]="!isAvailable()"
                    (purchase)="purchase.emit(offer())"
                  />
                </div>
              </footer>
            </div>
          </article>

          <article
            #backFace
            class="offer-face offer-face--back"
            [attr.aria-labelledby]="'offer-back-title-' + offer().id"
            [attr.aria-hidden]="!isFlipped()"
            [attr.inert]="isFlipped() ? null : ''"
          >
            <header class="back-header">
              <span class="back-icon" aria-hidden="true">
                <generic-icon [name]="itemIcon()" [size]="52" />
                @if (offer().itemType === 'BOOST_COINS') {
                  <span class="coin-fallback coin-fallback--large">C</span>
                }
              </span>
              <span class="back-identity">
                <generic-badge [tone]="cardTone()" appearance="solid" size="sm">
                  {{ categoryLabel() }}
                </generic-badge>
                <h3 [id]="'offer-back-title-' + offer().id">{{ offer().name }}</h3>
              </span>
            </header>

            <p class="back-description">
              {{ offer().description || 'Esta recompensa no tiene una descripción adicional.' }}
            </p>

            <p class="effect effect--back">
              <span class="effect__label">Efecto</span>
              {{ effectSummary() }}
            </p>

            <div class="back-meta">
              <span>
                <small>Precio</small>
                <generic-coin-counter [count]="offer().coinPrice" size="sm" />
              </span>
              <span>
                <small>Disponibilidad</small>
                <strong [class.stock--empty]="!isAvailable()">{{ stockLabel() }}</strong>
              </span>
            </div>

            <footer class="actions back-actions">
              <generic-button
                class="catalog-action back-action"
                variant="ghost"
                size="sm"
                (click)="hideDetails()"
              >
                Volver
              </generic-button>
              <app-purchase-button
                class="catalog-action"
                [disabled]="!isAvailable()"
                (purchase)="purchase.emit(offer())"
              />
            </footer>
          </article>
        </div>
      </div>
    </generic-card>
  `,
  styles: `
    .flip-shell {
      height: 100%;
      perspective: 75rem;
    }

    .flip-stage {
      display: grid;
      height: 100%;
      transform-style: preserve-3d;
      transition: transform 500ms cubic-bezier(0.22, 0.75, 0.25, 1);
    }

    .flip-shell.is-flipped .flip-stage {
      transform: rotateY(180deg);
    }

    .offer-face {
      grid-row: 1;
      grid-column: 1;
      box-sizing: border-box;
      height: 18.5rem;
      min-width: 0;
      min-height: 0;
      overflow: hidden;
      background: var(--offer-card-bg);
      backface-visibility: hidden;
      -webkit-backface-visibility: hidden;
    }

    .offer-face[aria-hidden='true'] {
      pointer-events: none;
    }

    .offer-face--front {
      display: grid;
      grid-template-columns: minmax(4.5rem, 23%) minmax(0, 1fr);
    }

    .offer-face--back {
      display: grid;
      grid-template-rows: auto auto minmax(3.5rem, auto) auto auto;
      gap: 0.65rem;
      padding: 0.85rem;
      transform: rotateY(180deg);
    }

    .offer__body {
      display: grid;
      grid-template-rows: auto auto minmax(4rem, auto) auto;
      gap: 0.75rem;
      min-width: 0;
      padding: 0.9rem;
    }

    .offer__eyebrow,
    .actions {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    .offer__eyebrow {
      justify-content: space-between;
      gap: 0.5rem;
      min-height: 1.75rem;
    }

    h3 {
      margin: 0;
      color: var(--text-primary);
      font-family: var(--font-retro);
      font-size: 0.9rem;
      line-height: 1.35;
    }

    .effect {
      margin: 0;
      padding: 0.55rem 0.65rem;
      color: var(--offer-effect-text);
      border: 1px solid var(--border-subtle);
      border-left: 2px solid var(--offer-accent);
      background: color-mix(in srgb, var(--offer-accent) 10%, transparent);
      font-family: var(--font-arcade);
      font-size: 0.8rem;
      line-height: 1.35;
    }

    .effect__label {
      display: block;
      margin-bottom: 0.2rem;
      color: var(--offer-accent);
      font-size: 0.68rem;
      font-weight: 800;
      letter-spacing: 0.14em;
      text-transform: uppercase;
    }

    .stock {
      min-width: 0;
      color: var(--text-muted, #a7afc0);
      font-size: 0.75rem;
      text-align: right;
    }

    .stock--empty {
      color: #ff9a94;
    }

    .offer__footer {
      display: grid;
      gap: 0.65rem;
    }

    .actions {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .back-header {
      display: grid;
      grid-template-columns: 4.75rem minmax(0, 1fr);
      align-items: center;
      gap: 0.75rem;
    }

    .back-icon {
      display: grid;
      width: 4.5rem;
      height: 4.5rem;
      place-items: center;
      border: 1px solid color-mix(in srgb, var(--offer-accent) 58%, var(--border-subtle));
      border-radius: 4px;
      background:
        radial-gradient(
          circle,
          color-mix(in srgb, var(--offer-accent) 22%, transparent),
          transparent 68%
        ),
        var(--offer-card-alt);
      box-shadow: 0 0 1rem
        color-mix(in srgb, var(--offer-accent) var(--offer-halo-strength), transparent);
    }

    .back-identity {
      display: grid;
      justify-items: start;
      gap: 0.55rem;
      min-width: 0;
    }

    .back-description {
      margin: 0;
      color: var(--text-primary);
      font-size: 0.78rem;
      line-height: 1.45;
    }

    .effect--back {
      min-height: 0;
    }

    .back-meta {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0.55rem;
    }

    .back-meta > span {
      display: grid;
      align-content: start;
      gap: 0.2rem;
      min-width: 0;
      color: var(--text-primary);
      font-size: 0.72rem;
    }

    .back-meta small {
      color: var(--text-muted);
      font-size: 0.62rem;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }

    .back-actions {
      align-self: end;
    }

    .catalog-action {
      display: flex;
      min-width: 0;
    }

    :host ::ng-deep .catalog-action > .btn,
    :host ::ng-deep .catalog-action generic-button > .btn {
      width: 100%;
      min-height: 2rem;
      box-sizing: border-box;
      padding: 0.4rem 0.5rem;
      font-size: 0.7rem;
      line-height: 1;
      white-space: nowrap;
    }

    @media (max-width: 420px) {
      .offer-face--front {
        grid-template-columns: 4.25rem minmax(0, 1fr);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .flip-stage {
        transition: none;
      }

      :host {
        transition: none;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OfferCardComponent {
  readonly offer = input.required<MarketplaceOffer>();
  readonly purchase = output<MarketplaceOffer>();

  protected readonly isFlipped = signal(false);
  private readonly frontFace = viewChild<ElementRef<HTMLElement>>('frontFace');
  private readonly backFace = viewChild<ElementRef<HTMLElement>>('backFace');

  protected readonly isAvailable = computed(() => isMarketplaceOfferAvailable(this.offer()));
  protected readonly itemIcon = computed(() => ITEM_ICONS[this.offer().itemType]);
  protected readonly cardTone = computed(() => ITEM_TONES[this.offer().itemType]);
  protected readonly categoryLabel = computed(
    () => this.offer().badgeLabel ?? describeItemType(this.offer().itemType),
  );
  protected readonly effectSummary = computed(
    () => this.offer().configuration?.effectSummary ?? 'Consultá el detalle de esta recompensa.',
  );
  protected readonly stockLabel = computed(() => {
    if (!this.isAvailable()) {
      return 'Agotado';
    }
    if (!this.offer().limitedStock) {
      return 'Stock ilimitado';
    }
    return `${this.offer().availableStock ?? 0} disponibles`;
  });

  protected showDetails(): void {
    this.isFlipped.set(true);
    this.focusAction(this.backFace);
  }

  protected hideDetails(): void {
    this.isFlipped.set(false);
    this.focusAction(this.frontFace);
  }

  private focusAction(face: typeof this.backFace): void {
    setTimeout(() => face()?.nativeElement.querySelector('button')?.focus());
  }
}
