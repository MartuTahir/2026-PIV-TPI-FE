import { CourseCatalogManageOffer } from '../../data-access/catalog-manage.models';
import { toProfessorCardOffer } from './professor-offer-card.mapper';

describe('toProfessorCardOffer', () => {
  const offer: CourseCatalogManageOffer = {
    id: 101,
    courseId: 'C1',
    templateId: 'shield-base',
    itemType: 'SHIELD',
    customName: 'Escudo Arcano',
    customDescription: 'Protects one attempt.',
    coinPrice: 350,
    totalStock: 10,
    availableStock: 4,
    unitsSold: 6,
    active: false,
    configuration: { itemType: 'SHIELD', charges: 1, applicableChallenges: 'ALL' },
    effectSummary: 'Protects one attempt.',
  };

  it('preserves identity, names and real configuration without altering the source', () => {
    const original = structuredClone(offer);
    const card = toProfessorCardOffer(offer);

    expect(card.id).toBe(101);
    expect(card.courseId).toBe('C1');
    expect(card.templateId).toBe('shield-base');
    expect(card.name).toBe('Escudo Arcano');
    expect(card.description).toBe(offer.customDescription);
    expect(card.configuration?.charges).toBe(1);
    expect(card.configuration?.effectSummary).toBe(offer.effectSummary);
    expect(card.active).toBe(false);
    expect(offer).toEqual(original);
  });

  it('retains sold-out limited stock rather than treating zero as unlimited', () => {
    const card = toProfessorCardOffer({ ...offer, totalStock: 0, availableStock: 0 });
    expect(card.limitedStock).toBe(true);
    expect(card.totalStock).toBe(0);
    expect(card.availableStock).toBe(0);
  });

  it('retains undefined stock for an unlimited offer', () => {
    const card = toProfessorCardOffer({
      ...offer,
      totalStock: undefined,
      availableStock: undefined,
    });
    expect(card.limitedStock).toBe(false);
    expect(card.totalStock).toBeUndefined();
    expect(card.availableStock).toBeUndefined();
  });
});
