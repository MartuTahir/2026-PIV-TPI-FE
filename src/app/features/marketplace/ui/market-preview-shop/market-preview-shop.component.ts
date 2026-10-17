import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { GenericCard, GenericPagination } from '@2026-p4-fe/ui';

import { I18nPort, TPipe } from '../../../../core/i18n';

import { PreviewOffer } from '../../data-access/market-preview.models';
import { MarketPreviewOfferCardComponent } from '../market-preview-offer-card/market-preview-offer-card.component';
import { CatalogOfferView, TYPE_TONES } from '../catalog-offer/catalog-offer-view';

@Component({
  selector: 'app-market-preview-shop',
  imports: [GenericCard, GenericPagination, MarketPreviewOfferCardComponent, TPipe],
  template: `
    <generic-card padding="md">
      <section class="shop" aria-labelledby="preview-shop-title">
        <header class="heading">
          <h2 id="preview-shop-title">{{ 'marketplace.preview.shopTitle' | t }}</h2>
        </header>

        <div
          #offersList
          class="offers"
          tabindex="-1"
          role="list"
          [attr.aria-label]="'marketplace.preview.offers' | t"
        >
          @for (shopOffer of offerViews(); track shopOffer.offer.id) {
            <app-market-preview-offer-card
              role="listitem"
              [offer]="shopOffer.view"
              [compact]="true"
              [discount]="shopOffer.offer.discount"
              [lack]="shopOffer.lack"
              (buy)="buy.emit(shopOffer.offer)"
            />
          }
        </div>
        @if (total() > pageSize) {
          <generic-pagination
            [page]="page()"
            [pageSize]="pageSize"
            [pageSizeOptions]="noPageSizeChoices"
            [total]="total()"
            [noun]="'marketplace.catalog.noun' | t"
            [showingLabel]="'common.pagination.showing' | t"
            [ofLabel]="'common.pagination.of' | t"
            [pageSizeLabel]="'common.pagination.pageSize' | t"
            [navLabel]="'common.pagination.nav' | t"
            [previousLabel]="'common.pagination.previous' | t"
            [nextLabel]="'common.pagination.next' | t"
            [pageLabel]="'common.pagination.page' | t"
            (pageChange)="onPageChange($event)"
          />
        }
      </section>
    </generic-card>
  `,
  styleUrl: './market-preview-shop.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarketPreviewShopComponent {
  private readonly i18n = inject(I18nPort);
  private readonly offersList = viewChild<ElementRef<HTMLElement>>('offersList');

  readonly offers = input.required<readonly PreviewOffer[]>();
  readonly total = input.required<number>();
  readonly page = input.required<number>();
  readonly balance = input.required<number>();
  readonly pageChange = output<number>();
  readonly buy = output<PreviewOffer>();

  protected readonly pageSize = 6;
  protected readonly noPageSizeChoices: number[] = [];

  /** The preview offers drawn by the catalog's own offer card / row, in shop mode. */
  protected readonly offerViews = computed(() => {
    this.i18n.lang();
    const stock = { text: '', urgent: false };
    return this.offers().map(offer => {
      return {
        offer,
        lack: Math.max(0, offer.price - this.balance()),
        view: {
          id: offer.id,
          name: this.i18n.t(`marketplace.preview.offerNames.${offer.nameKey}`),
          typeLabel: this.i18n.t(`marketplace.preview.types.${offer.type}`),
          effect: this.i18n.t(`marketplace.preview.offerEffects.${offer.effectKey}`),
          price: offer.price,
          tone: TYPE_TONES[offer.type],
          kind: offer.kind,
          tier: 1,
          state: 'ACTIVE',
          statusLabel: '',
          paused: false,
          stock,
          sold: '',
          publicationExpiry: null,
          facts: [stock],
        } satisfies CatalogOfferView,
      };
    });
  });

  protected onPageChange(page: number): void {
    this.pageChange.emit(page);
    this.offersList()?.nativeElement.focus({ preventScroll: true });
  }
}
