import { CourseCatalogManageOffer } from './catalog-manage.models';
import { togglePayload } from './catalog-manage-update';

const OFFER: CourseCatalogManageOffer = {
  id: 7,
  courseId: 'c-1',
  templateId: 'tpl-shield',
  itemType: 'SHIELD',
  customName: 'Escudo Rúnico',
  customDescription: 'Protege',
  coinPrice: 350,
  totalStock: 10,
  unitsSold: 2,
  active: true,
  configuration: { itemType: 'SHIELD', charges: 2, applicableChallenges: 'ALL' },
};

describe('togglePayload', () => {
  it('keeps the offer as it is and only sets active', () => {
    expect(togglePayload(OFFER, false)).toEqual({
      customName: 'Escudo Rúnico',
      customDescription: 'Protege',
      coinPrice: 350,
      totalStock: 10,
      active: false,
    });
  });

  it('asks for unlimited stock when the offer has no limit', () => {
    expect(togglePayload({ ...OFFER, totalStock: undefined }, true)).toEqual({
      customName: 'Escudo Rúnico',
      customDescription: 'Protege',
      coinPrice: 350,
      unlimitedStock: true,
      active: true,
    });
  });

  it('leaves the description out of the way when the offer has none', () => {
    const payload = togglePayload({ ...OFFER, customDescription: undefined }, false);

    expect(payload.customDescription).toBeUndefined();
    expect(payload.active).toBe(false);
  });
});
