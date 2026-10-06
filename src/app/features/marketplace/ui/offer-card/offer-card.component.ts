import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { AppearanceService, ArcadeTone, GenericCard, GenericIconName } from '@2026-p4-fe/ui';

import {
  MarketplaceOffer,
  isMarketplaceOfferAvailable,
} from '../../data-access/marketplace.models';
import { describeItemType } from '../../data-access/offer-effect.text';
import { OfferCardBackComponent } from './offer-card-back.component';
import { OfferCardFrontComponent } from './offer-card-front.component';
import { OfferCardAdministration, OfferCardRole, OfferCardView } from './offer-card-view';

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
  host: { '[attr.data-tone]': 'view().tone', '[attr.data-role]': 'variant()' },
  imports: [GenericCard, OfferCardFrontComponent, OfferCardBackComponent],
  template: `
    <generic-card [tone]="view().tone" padding="none">
      <div class="flip-shell" [class.is-flipped]="isFlipped()">
        <div class="flip-stage">
          <article
            #frontFace
            class="offer-face offer-face-front"
            [attr.aria-labelledby]="'offer-title-' + offer().id"
            [attr.aria-hidden]="isFlipped()"
            [attr.inert]="isFlipped() ? '' : null"
          >
            <app-offer-card-front
              [view]="view()"
              [role]="variant()"
              [administration]="administration()"
              [courseClosed]="courseClosed()"
              (edit)="edit.emit(offer().id)"
              (details)="showDetails()"
              (purchase)="purchase.emit($event)"
            />
          </article>
          <article
            #backFace
            class="offer-face offer-face-back"
            [attr.aria-labelledby]="'offer-back-title-' + offer().id"
            [attr.aria-hidden]="!isFlipped()"
            [attr.inert]="isFlipped() ? null : ''"
          >
            <app-offer-card-back
              [view]="view()"
              [role]="variant()"
              [administration]="administration()"
              [courseClosed]="courseClosed()"
              (edit)="edit.emit(offer().id)"
              (back)="hideDetails()"
              (purchase)="purchase.emit($event)"
            />
          </article>
        </div>
      </div>
    </generic-card>
  `,
  styleUrl: './offer-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OfferCardComponent {
  readonly offer = input.required<MarketplaceOffer>();
  readonly purchase = output<MarketplaceOffer>();
  /** Selects controls without changing the shared artwork or animation. */
  readonly variant = input<OfferCardRole>('student');
  readonly administration = input<OfferCardAdministration>();
  /** True when Courses archived the course: the card keeps showing, but cannot buy nor edit. */
  readonly courseClosed = input(false);
  readonly edit = output<number>();
  protected readonly isFlipped = signal(false);
  private readonly injector = inject(Injector);
  private readonly appearance = inject(AppearanceService);
  private readonly frontFace = viewChild<ElementRef<HTMLElement>>('frontFace');
  private readonly backFace = viewChild<ElementRef<HTMLElement>>('backFace');
  protected readonly view = computed<OfferCardView>(() => {
    const offer = this.offer();
    const available = isMarketplaceOfferAvailable(offer);
    return {
      offer,
      available,
      tone: ITEM_TONES[offer.itemType],
      icon:
        offer.itemType === 'BOOST_COINS' && this.appearance.appearance() === 'sober'
          ? 'upload'
          : ITEM_ICONS[offer.itemType],
      category: offer.badgeLabel ?? describeItemType(offer.itemType),
      effect: offer.configuration?.effectSummary ?? 'Consultá el detalle de esta recompensa.',
      stock:
        this.variant() === 'professor'
          ? !offer.limitedStock
            ? 'Stock ilimitado'
            : `${offer.availableStock ?? 0} / ${offer.totalStock ?? 0} disponibles`
          : !available
            ? 'Agotado'
            : !offer.limitedStock
              ? 'Stock ilimitado'
              : `${offer.availableStock ?? 0} disponibles`,
    };
  });

  protected showDetails(): void {
    this.isFlipped.set(true);
    this.focusAction(this.backFace, true);
  }
  protected hideDetails(): void {
    this.isFlipped.set(false);
    this.focusAction(this.frontFace, false);
  }
  private focusAction(face: typeof this.backFace, expectedFlipped: boolean): void {
    afterNextRender(
      () => {
        if (this.isFlipped() === expectedFlipped) {
          face()?.nativeElement.querySelector<HTMLButtonElement>('button')?.focus();
        }
      },
      { injector: this.injector },
    );
  }
}
