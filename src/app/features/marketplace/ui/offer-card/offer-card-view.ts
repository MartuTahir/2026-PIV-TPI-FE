import { ArcadeTone, GenericIconName } from '@2026-p4-fe/ui';

import { MarketplaceOffer } from '../../data-access/marketplace.models';
import { OfferPublicationState } from '../../data-access/offer-publication';

/** Role-specific controls; the default storefront remains student-facing. */
export type OfferCardRole = 'student' | 'professor';

/** Read-only administration data, never used to authorize a purchase. */
export interface OfferCardAdministration {
  readonly active: boolean;
  readonly unitsSold: number;
  readonly itemValidityDays?: number;
  /** Publication deadline; once reached the offer shows as expired, whatever `active` says. */
  readonly publicationExpiresAt?: string;
  /** State resolved by the container against its clock; computed on the spot when absent. */
  readonly publicationState?: OfferPublicationState;
}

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
