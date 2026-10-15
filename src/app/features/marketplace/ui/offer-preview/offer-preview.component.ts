import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCard,
  GenericItemIcon,
  GenericOfferCard,
  GenericOfferFact,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { CatalogOfferView } from '../catalog-offer/catalog-offer-view';

/**
 * What the student will see of an offer being edited: the same kit card the
 * catalog draws, without the professor's facts (units sold, publication
 * status), a disabled "Comprar" action and the description under it.
 * Presentational: an undefined `offer` means no type has been chosen yet.
 */
@Component({
  selector: 'app-offer-preview',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    GenericBadge,
    GenericButton,
    GenericCard,
    GenericItemIcon,
    GenericOfferCard,
    TPipe,
  ],
  template: `
    <aside class="offer-preview" aria-labelledby="offer-preview-title">
      <h2 id="offer-preview-title">{{ 'marketplace.shop.previewTitle' | t }}</h2>
      <p class="sub">{{ 'marketplace.shop.previewSub' | t }}</p>

      @if (offer(); as view) {
        <ng-template #art>
          <generic-item-icon [kind]="view.kind" [tier]="view.tier" [size]="44" />
        </ng-template>
        <ng-template #coin>
          <generic-item-icon kind="coin" [size]="18" />
        </ng-template>

        @if (view.price !== null) {
          <generic-offer-card
            [name]="view.name"
            [typeLabel]="view.typeLabel"
            [effect]="view.effect"
            [price]="view.price"
            [facts]="facts()"
            [tone]="view.tone"
            [paused]="paused()"
            [priceTerm]="'marketplace.shop.priceTerm' | t"
            [factTerm]="'marketplace.shop.factTerm' | t"
          >
            <ng-container art><ng-container [ngTemplateOutlet]="art" /></ng-container>
            <ng-container coin><ng-container [ngTemplateOutlet]="coin" /></ng-container>
            <ng-container actions>
              <generic-button variant="primary" size="sm" [disabled]="true">
                {{ 'marketplace.shop.buy' | t }}
              </generic-button>
            </ng-container>
          </generic-offer-card>
        } @else {
          <!-- UI-kit gap: GenericOfferCard has no pending-price input or price slot; see the price ODD. -->
          <generic-card padding="none">
            <div class="pending-offer" [class.paused]="paused()">
              <div class="pending-art" [class]="'pending-art tone-' + view.tone">
                <ng-container [ngTemplateOutlet]="art" />
              </div>
              <div class="pending-body">
                <div class="pending-meta">
                  <generic-badge [tone]="view.tone" size="sm">{{ view.typeLabel }}</generic-badge>
                </div>
                <h3 class="pending-name">{{ view.name }}</h3>
                @if (view.effect) {
                  <p class="pending-effect">{{ view.effect }}</p>
                }
                <dl class="pending-facts">
                  <div>
                    <dt class="visually-hidden">{{ 'marketplace.shop.priceTerm' | t }}</dt>
                    <dd class="pending-price">
                      <span class="pending-coin" aria-hidden="true">
                        <ng-container [ngTemplateOutlet]="coin" />
                      </span>
                      {{ 'marketplace.offerForm.pricePending' | t }}
                    </dd>
                  </div>
                  @for (fact of facts(); track factText(fact)) {
                    <div>
                      <dt class="visually-hidden">{{ 'marketplace.shop.factTerm' | t }}</dt>
                      <dd [class.urgent]="factUrgent(fact)">{{ factText(fact) }}</dd>
                    </div>
                  }
                </dl>
                <div class="pending-actions">
                  <generic-button variant="primary" size="sm" [disabled]="true">
                    {{ 'marketplace.shop.buy' | t }}
                  </generic-button>
                </div>
              </div>
            </div>
          </generic-card>
        }

        @if (description()) {
          <p class="desc">{{ description() }}</p>
        }
      } @else {
        <div class="tpi-empty">
          <svg class="tpi-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
            <path d="M3 6h18" />
            <path d="M16 10a4 4 0 0 1-8 0" />
          </svg>
          <p>{{ 'marketplace.shop.previewEmpty' | t }}</p>
        </div>
      }
    </aside>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .offer-preview {
      position: sticky;
      /* Clears the shell's top bar, as the mock does. */
      top: 5rem;
    }

    h2 {
      margin: 0;
      color: var(--text-primary);
      font-family: var(--font-retro);
      font-size: var(--fs-h3-px);
      line-height: 1.5;
      font-weight: 400;
    }

    :host-context([data-appearance='sober']) h2 {
      font-size: var(--fs-h3);
      font-weight: 700;
      line-height: 1.3;
    }

    .sub {
      margin: 0.25rem 0 0.875rem;
      font-size: var(--fs-small);
      color: var(--text-muted);
    }

    /* The kit card fills its host (height: 100%): the host needs a height to fill.
       The kit name has no break rule and the card clips its overflow, so a long word
       breaks here (inherited) and the card grows instead of hiding it. */
    generic-offer-card {
      display: block;
      height: auto;
      overflow-wrap: anywhere;
    }

    .desc {
      margin: 0.75rem 0 0;
      font-size: var(--fs-small);
      color: var(--text-muted);
      overflow-wrap: anywhere;
    }

    .pending-offer {
      display: grid;
      grid-template-columns: 4.5rem minmax(0, 1fr);
      overflow: hidden;
      border-radius: inherit;
    }

    .pending-art {
      display: grid;
      place-items: center;
      border-inline-end: 1px solid var(--tpi-border);
      background: color-mix(in srgb, var(--tpi-primary) 14%, var(--tpi-surface));
    }

    .tone-secondary {
      background: color-mix(in srgb, var(--accent-secondary-fill) 14%, var(--tpi-surface));
    }
    .tone-gold {
      background: color-mix(in srgb, var(--accent-gold-fill) 14%, var(--tpi-surface));
    }
    .tone-danger {
      background: color-mix(in srgb, var(--tpi-danger) 14%, var(--tpi-surface));
    }

    .paused .pending-art generic-item-icon,
    .pending-coin {
      filter: grayscale(1);
      opacity: 0.5;
    }

    .pending-body {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      min-width: 0;
      padding: 1rem;
      overflow-wrap: anywhere;
    }

    .pending-name,
    .pending-effect {
      margin: 0;
    }
    .pending-name {
      font-family: var(--font-retro);
      font-size: var(--fs-h3-px);
      font-weight: 400;
      line-height: 1.6;
    }
    :host-context([data-appearance='sober']) .pending-name {
      font-family: inherit;
      font-size: var(--fs-h3);
      font-weight: 700;
      line-height: 1.3;
    }
    .pending-effect,
    .pending-facts {
      font-size: var(--fs-small);
    }
    .pending-facts {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 0.25rem 0.875rem;
      margin: 0;
      color: var(--tpi-text-secondary);
    }
    .pending-facts dd {
      margin: 0;
    }
    .pending-price {
      display: flex;
      align-items: center;
      gap: 0.3125rem;
      font-weight: 700;
    }
    .urgent {
      color: var(--tpi-danger);
      font-weight: 600;
    }
    .pending-actions {
      display: flex;
      justify-content: flex-end;
      margin-top: auto;
      padding-top: 0.375rem;
    }
    .visually-hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
      border: 0;
    }

    @media (max-width: 61.25rem) {
      .offer-preview {
        position: static;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OfferPreviewComponent {
  readonly offer = input<CatalogOfferView<number | null> | undefined>(undefined);
  readonly description = input('');
  /** Not going live: the card is drawn dimmed, as a paused offer is. */
  readonly paused = input(false);

  protected factText(fact: GenericOfferFact): string {
    return typeof fact === 'string' ? fact : fact.text;
  }

  protected factUrgent(fact: GenericOfferFact): boolean {
    return typeof fact !== 'string' && !!fact.urgent;
  }

  /** Stock and validity only: how many were sold is the professor's business. */
  protected readonly facts = computed<GenericOfferFact[]>(() => {
    const view = this.offer();
    return view ? [view.stock, ...(view.validity ? [view.validity] : [])] : [];
  });
}
