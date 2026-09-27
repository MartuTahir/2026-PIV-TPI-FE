import { MarketplaceOffer, isMarketplaceOfferAvailable } from './marketplace.models';

function createOffer(overrides: Partial<MarketplaceOffer> = {}): MarketplaceOffer {
  return {
    id: 1,
    courseId: 'course-1',
    templateId: 'shield-base',
    itemType: 'SHIELD',
    name: 'Escudo rúnico',
    coinPrice: 350,
    limitedStock: false,
    ...overrides,
  };
}

describe('isMarketplaceOfferAvailable', () => {
  it('keeps an active unlimited offer available', () => {
    expect(isMarketplaceOfferAvailable(createOffer())).toBe(true);
  });

  it('marks a limited offer without stock as unavailable', () => {
    const offer = createOffer({ limitedStock: true, availableStock: 0 });

    expect(isMarketplaceOfferAvailable(offer)).toBe(false);
  });

  it('marks an inactive offer as unavailable even when it has stock', () => {
    const offer = createOffer({ active: false, limitedStock: true, availableStock: 4 });

    expect(isMarketplaceOfferAvailable(offer)).toBe(false);
  });
});
