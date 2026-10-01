import { CourseCatalogManageOffer } from '../../data-access/catalog-manage.models';
import { MarketplaceOffer } from '../../data-access/marketplace.models';

/** Adapts management data for the shared card without changing either API contract. */
export function toProfessorCardOffer(offer: CourseCatalogManageOffer): MarketplaceOffer {
  return {
    id: offer.id,
    courseId: offer.courseId,
    templateId: offer.templateId,
    itemType: offer.itemType,
    name: offer.customName,
    description: offer.customDescription,
    coinPrice: offer.coinPrice,
    totalStock: offer.totalStock,
    availableStock: offer.availableStock,
    limitedStock: offer.totalStock !== undefined,
    active: offer.active,
    configuration: { ...offer.configuration, effectSummary: offer.effectSummary },
  };
}
