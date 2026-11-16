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
    icon: { shape: 1, variant: 'default' },
    active: true,
    configuration: {
      itemType: 'SHIELD',
      charges: 2,
      applicableChallenges: 'ALL',
      usableInExams: true,
    },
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
  it("shows a boost's effect as tpi-market writes it, scope included", () => {
    const summary = 'Multiplica XP x1,5 (Válido por 2 intentos · Solo ejercicios prácticos)';
    const view = toCatalogOfferView(
      i18n,
      offer({
        itemType: 'BOOST_XP',
        configuration: {
          itemType: 'BOOST_XP',
          multiplier: 1.5,
          boostMode: 'PER_EXAM',
          attempts: 2,
          applicableChallenges: 'PRACTICAL_ONLY',
          usableInExams: true,
        },
        effectSummary: summary,
      }),
      'ACTIVE',
    );

    expect(view.effect).toBe(summary);
  });

  it('maps each item type to its label, tone and sprite kind', () => {
    const life = toCatalogOfferView(
      i18n,
      offer({
        itemType: 'LIFE',
        configuration: { itemType: 'LIFE', livesGranted: 2 },
      }),
      'ACTIVE',
    );
    expectFields(life, { typeLabel: 'Vida extra', tone: 'danger', kind: 'heart' });

    const xp = toCatalogOfferView(
      i18n,
      offer({
        itemType: 'BOOST_XP',
        configuration: { itemType: 'BOOST_XP', multiplier: 1.5, boostMode: 'TTL' },
      }),
      'ACTIVE',
    );
    expectFields(xp, { tone: 'secondary', kind: 'xp-boost' });

    const coins = toCatalogOfferView(
      i18n,
      offer({
        itemType: 'BOOST_COINS',
        configuration: { itemType: 'BOOST_COINS', multiplier: 2, boostMode: 'TTL' },
      }),
      'ACTIVE',
    );
    expectFields(coins, { tone: 'gold', kind: 'coins-boost' });
  });

  it('draws the stored icon, whatever the strength of the item', () => {
    const view = toCatalogOfferView(
      i18n,
      offer({
        configuration: {
          itemType: 'SHIELD',
          charges: 9,
          applicableChallenges: 'ALL',
          usableInExams: true,
        },
        icon: { shape: 2, variant: 'amber' },
      }),
      'ACTIVE',
    );

    expectFields(view, { tier: 2, variant: 'amber' });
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

  it('exposes stock and sold units without an item expiry', () => {
    const view = toCatalogOfferView(
      i18n,
      offer({ totalStock: 5, availableStock: 5, unitsSold: 0 }),
      'ACTIVE',
    );
    expect(view.sold).toBe('0 vendidas');
    expect(view.stock).toEqual({ text: '5 de 5 disponibles', urgent: false });
    expect(view.publicationExpiry).toBeNull();
  });

  it('writes the sold units in singular for one and plural otherwise', () => {
    const soldOf = (unitsSold: number): string =>
      toCatalogOfferView(
        i18n,
        offer({ totalStock: 10, availableStock: 10 - unitsSold, unitsSold }),
        'ACTIVE',
      ).sold;
    expect(soldOf(0)).toBe('0 vendidas');
    expect(soldOf(1)).toBe('1 vendida');
    expect(soldOf(2)).toBe('2 vendidas');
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
