import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import {
  GenericButton,
  GenericIcon,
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
  imports: [NgTemplateOutlet, GenericButton, GenericIcon, GenericItemIcon, GenericOfferCard, TPipe],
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
          <generic-icon name="bag" [size]="28" />
          <p>{{ 'marketplace.shop.previewEmpty' | t }}</p>
        </div>
      }
    </aside>
  `,
  styleUrl: './offer-preview.component.css',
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
