import { spanishI18n } from '../../../../core/i18n/i18n-testing';
import { CourseCatalogManageOffer } from '../../data-access/catalog-manage.models';
import { lackWords, toCatalogOfferView } from './catalog-offer-view';

function offer(overrides: Partial<CourseCatalogManageOffer> = {}): CourseCatalogManageOffer {
  return {
    id: 1,
    courseId: 'C1',
    templateId: 'shield',
    itemType: 'SHIELD',
    customName: 'Escudo Arcano',
    coinPrice: 350,
    unitsSold: 0,
    active: true,
    configuration: { itemType: 'SHIELD', charges: 2, applicableChallenges: 'ALL' },
    effectSummary: 'Absorbe un fallo.',
    ...overrides,
  };
}

/** Compares only the given fields of the view. */
function expectFields<T extends object>(actual: T, expected: Partial<T>): void {
  const picked: Partial<T> = {};
  for (const key of Object.keys(expected) as (keyof T)[]) {
    picked[key] = actual[key];
  }
  expect(picked).toEqual(expected);
}

const i18n = spanishI18n();

describe('toCatalogOfferView', () => {
  it('maps each item type to its label, tone and sprite kind', () => {
    const life = toCatalogOfferView(
      i18n,
      offer({
        itemType: 'LIFE',
        configuration: { itemType: 'LIFE', livesGranted: 2 },
      }),
      'ACTIVE',
    );
    expectFields(life, { typeLabel: 'Vida extra', tone: 'danger', kind: 'heart', tier: 2 });

    const xp = toCatalogOfferView(
      i18n,
      offer({
        itemType: 'BOOST_XP',
        configuration: { itemType: 'BOOST_XP', multiplier: 1.5, boostMode: 'TTL' },
      }),
      'ACTIVE',
    );
    expectFields(xp, { tone: 'secondary', kind: 'xp-boost', tier: 2 });

    const coins = toCatalogOfferView(
      i18n,
      offer({
        itemType: 'BOOST_COINS',
        configuration: { itemType: 'BOOST_COINS', multiplier: 2, boostMode: 'TTL' },
      }),
      'ACTIVE',
    );
    expectFields(coins, { tone: 'gold', kind: 'coins-boost', tier: 3 });
  });

  it('grows the sprite tier with the strength, clamped to what the kit supports', () => {
    const shield = (charges: number): number =>
      toCatalogOfferView(
        i18n,
        offer({ configuration: { itemType: 'SHIELD', charges, applicableChallenges: 'ALL' } }),
        'ACTIVE',
      ).tier;
    expect([shield(1), shield(3), shield(9)]).toEqual([1, 3, 4]);

    const boost = (multiplier: number): number =>
      toCatalogOfferView(
        i18n,
        offer({
          itemType: 'BOOST_XP',
          configuration: { itemType: 'BOOST_XP', multiplier, boostMode: 'TTL' },
        }),
        'ACTIVE',
      ).tier;
    expect([boost(1.25), boost(1.75), boost(2.5)]).toEqual([1, 2, 3]);
  });

  it('labels the publication state and flags non-active offers as paused', () => {
    expectFields(toCatalogOfferView(i18n, offer(), 'ACTIVE'), {
      statusLabel: 'Activa',
      paused: false,
    });
    expectFields(toCatalogOfferView(i18n, offer({ active: false }), 'INACTIVE'), {
      statusLabel: 'Pausada',
      paused: true,
    });
    expectFields(toCatalogOfferView(i18n, offer(), 'EXPIRED'), {
      statusLabel: 'Vencida',
      paused: true,
    });
  });

  it('describes unlimited, limited and sold-out stock', () => {
    expect(toCatalogOfferView(i18n, offer(), 'ACTIVE').stock).toEqual({
      text: 'Stock ilimitado',
      urgent: false,
    });
    expect(
      toCatalogOfferView(i18n, offer({ totalStock: 10, availableStock: 4, unitsSold: 6 }), 'ACTIVE')
        .stock,
    ).toEqual({ text: '4 de 10 disponibles', urgent: false });
    expect(
      toCatalogOfferView(i18n, offer({ totalStock: 2, availableStock: 0, unitsSold: 2 }), 'ACTIVE')
        .stock,
    ).toEqual({ text: 'Agotada', urgent: true });
  });

  it('derives the available units from the sold ones when the backend omits them', () => {
    expect(
      toCatalogOfferView(i18n, offer({ totalStock: 10, unitsSold: 3 }), 'ACTIVE').stock.text,
    ).toBe('7 de 10 disponibles');
  });

  it('lists stock, sold units and validity as facts, in that order', () => {
    const view = toCatalogOfferView(
      i18n,
      offer({ totalStock: 5, availableStock: 5, unitsSold: 0, itemValidityDays: 7 }),
      'ACTIVE',
    );
    expect(view.sold).toBe('0 vendidas');
    expect(view.validity).toBe('Vence a los 7 días');
    expect(view.facts).toEqual([
      { text: '5 de 5 disponibles', urgent: false },
      '0 vendidas',
      'Vence a los 7 días',
    ]);
    expect(toCatalogOfferView(i18n, offer(), 'ACTIVE').validity).toBeNull();
    expect(toCatalogOfferView(i18n, offer({ itemValidityDays: 1 }), 'ACTIVE').validity).toBe(
      'Vence al día',
    );
  });

  it('falls back to an empty effect when the backend sent no summary', () => {
    expect(toCatalogOfferView(i18n, offer({ effectSummary: undefined }), 'ACTIVE').effect).toBe('');
  });
});

describe('lackWords', () => {
  it('is singular for exactly one coin', () => {
    expect(lackWords(i18n, 1)).toEqual({ verb: 'Te falta', unit: 'moneda' });
  });

  it('is plural otherwise', () => {
    expect(lackWords(i18n, 2)).toEqual({ verb: 'Te faltan', unit: 'monedas' });
    expect(lackWords(i18n, 300)).toEqual({ verb: 'Te faltan', unit: 'monedas' });
  });
});
