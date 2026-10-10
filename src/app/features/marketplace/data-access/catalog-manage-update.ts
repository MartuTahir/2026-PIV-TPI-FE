import { CatalogOfferUpdateRequest, CourseCatalogManageOffer } from './catalog-manage.models';

/** What the PATCH needs to flip `active` and leave everything else of the offer as it is. */
export function togglePayload(
  offer: CourseCatalogManageOffer,
  active: boolean,
): CatalogOfferUpdateRequest {
  return {
    customName: offer.customName,
    customDescription: offer.customDescription,
    coinPrice: offer.coinPrice,
    ...(offer.totalStock === undefined
      ? { unlimitedStock: true }
      : { totalStock: offer.totalStock }),
    active,
  };
}
