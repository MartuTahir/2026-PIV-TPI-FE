import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCard,
  GenericIcon,
  GenericItemIcon,
  GenericOfferCard,
  GenericOfferFact,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { CatalogOfferView } from '../catalog-offer/catalog-offer-view';
import { ItemVariantSpriteComponent } from '../item-icon-picker/item-variant-sprite.component';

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
    GenericIcon,
    GenericItemIcon,
    GenericOfferCard,
    ItemVariantSpriteComponent,
    TPipe,
  ],
  template: `
    <aside class="offer-preview" aria-labelledby="offer-preview-title">
      <h2 id="offer-preview-title">{{ 'marketplace.shop.previewTitle' | t }}</h2>
      <p class="sub">{{ 'marketplace.shop.previewSub' | t }}</p>

      @if (offer(); as view) {
        <ng-template #art>
          @if (iconVariant()) {
            <app-item-variant-sprite
              [kind]="view.kind"
              [variant]="iconVariant()"
              [tier]="view.tier"
              [size]="44"
            />
          } @else {
            <generic-item-icon [kind]="view.kind" [tier]="view.tier" [size]="44" />
          }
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
  readonly offer = input<CatalogOfferView<number | null> | undefined>(undefined);
  readonly description = input('');
  /** Not going live: the card is drawn dimmed, as a paused offer is. */
  readonly paused = input(false);
  /** Colour variant picked for the item's icon; empty draws the kit sprite. */
  readonly iconVariant = input('');

  protected factText(fact: GenericOfferFact): string {
    return typeof fact === 'string' ? fact : fact.text;
  }

  protected factUrgent(fact: GenericOfferFact): boolean {
    return typeof fact !== 'string' && !!fact.urgent;
  }

  /** Stock only: sales and publication status are the professor's business. */
  protected readonly facts = computed<GenericOfferFact[]>(() => {
    const view = this.offer();
    return view ? [view.stock] : [];
  });
}
