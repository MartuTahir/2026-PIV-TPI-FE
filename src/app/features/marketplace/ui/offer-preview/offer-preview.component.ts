import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { GenericButton, GenericItemIcon, GenericOfferCard, GenericOfferFact } from '@2026-p4-fe/ui';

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
  imports: [NgTemplateOutlet, GenericButton, GenericItemIcon, GenericOfferCard, TPipe],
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

    @media (max-width: 61.25rem) {
      .offer-preview {
        position: static;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OfferPreviewComponent {
  readonly offer = input<CatalogOfferView | undefined>(undefined);
  readonly description = input('');
  /** Not going live: the card is drawn dimmed, as a paused offer is. */
  readonly paused = input(false);

  /** Stock and validity only: how many were sold is the professor's business. */
  protected readonly facts = computed<GenericOfferFact[]>(() => {
    const view = this.offer();
    return view ? [view.stock, ...(view.validity ? [view.validity] : [])] : [];
  });
}
