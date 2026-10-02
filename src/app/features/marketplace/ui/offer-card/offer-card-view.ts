import { ArcadeTone, GenericIconName } from '@2026-p4-fe/ui';

import { MarketplaceOffer } from '../../data-access/marketplace.models';

/** Presentation data shared by the two faces of one offer. */
export interface OfferCardView {
  readonly offer: MarketplaceOffer;
  readonly tone: ArcadeTone;
  readonly icon: GenericIconName;
  readonly category: string;
  readonly available: boolean;
  readonly stock: string;
  readonly effect: string;
}
