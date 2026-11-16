import {
  ChestPrizeOfferSource,
  chestPrizeEligibility,
  savedChestPrizeBlock,
  toChestOfferOptions,
} from './chest-prize-offers';

const NOW = new Date(Date.UTC(2026, 9, 27, 12, 0, 0));

function offer(overrides: Partial<ChestPrizeOfferSource> = {}): ChestPrizeOfferSource {
  return {
    id: 1,
    templateId: 'shield-basic',
    itemType: 'SHIELD',
    name: 'Escudo',
    coinPrice: 50,
    availableStock: null,
    active: true,
    configuration: { charges: 1, applicableChallenges: 'ALL', usableInExams: false },
    ...overrides,
  };
}

const PER_EXAM_BOOST = {
  multiplier: 2,
  boostMode: 'PER_EXAM' as const,
  attempts: 1,
  consumptionRule: 'ALWAYS_CONSUME' as const,
};
const TTL_BOOST = { multiplier: 2, boostMode: 'TTL' as const, durationMinutes: 60 };

describe('chestPrizeEligibility', () => {
  it('accepts a complete shield, life and PER_EXAM boosts of both kinds', () => {
    expect(chestPrizeEligibility(offer())).toEqual({ eligible: true });
    expect(
      chestPrizeEligibility(offer({ itemType: 'LIFE', configuration: { livesGranted: 1 } })),
    ).toEqual({ eligible: true });
    for (const itemType of ['BOOST_XP', 'BOOST_COINS'] as const) {
      expect(chestPrizeEligibility(offer({ itemType, configuration: PER_EXAM_BOOST }))).toEqual({
        eligible: true,
      });
    }
  });

  it('refuses a boost by duration of both kinds, even a complete one', () => {
    for (const itemType of ['BOOST_XP', 'BOOST_COINS'] as const) {
      expect(chestPrizeEligibility(offer({ itemType, configuration: TTL_BOOST }))).toEqual({
        eligible: false,
        reason: 'TTL_BOOST',
      });
    }
  });

  it('refuses an offer its delivery cannot work with, before looking at the boost mode', () => {
    const incomplete: Partial<ChestPrizeOfferSource>[] = [
      { configuration: { charges: 0, applicableChallenges: 'ALL' } },
      { configuration: { charges: 1 } },
      { configuration: null },
      { itemType: 'LIFE', configuration: { livesGranted: 0 } },
      { itemType: 'BOOST_XP', configuration: { ...PER_EXAM_BOOST, attempts: 0 } },
      { itemType: 'BOOST_XP', configuration: { ...PER_EXAM_BOOST, consumptionRule: null } },
      { itemType: 'BOOST_XP', configuration: { ...PER_EXAM_BOOST, multiplier: null } },
      { itemType: 'BOOST_COINS', configuration: { ...TTL_BOOST, durationMinutes: null } },
      { templateId: ' ' },
      { name: '' },
    ];
    for (const overrides of incomplete) {
      expect(chestPrizeEligibility(offer(overrides))).toEqual({
        eligible: false,
        reason: 'INCOMPLETE',
      });
    }
  });

  it('accepts paused, expired and sold-out offers: the chest keeps a copy', () => {
    expect(chestPrizeEligibility(offer({ active: false }))).toEqual({ eligible: true });
    expect(chestPrizeEligibility(offer({ publicationExpiredAt: '2026-10-01T00:00:00' }))).toEqual({
      eligible: true,
    });
    expect(chestPrizeEligibility(offer({ availableStock: 0 }))).toEqual({ eligible: true });
  });
});

describe('toChestOfferOptions', () => {
  it('maps the state, the stock and the block of each offer', () => {
    const [option] = toChestOfferOptions([offer({ id: 7, availableStock: 0 })], NOW);
    expect(option).toEqual({
      id: 7,
      name: 'Escudo',
      coinPrice: 50,
      itemType: 'SHIELD',
      state: 'ACTIVE',
      soldOut: true,
      blockedReason: null,
    });
  });

  it('reads expiry from the deadline as UTC and from the final marker', () => {
    const options = toChestOfferOptions(
      [
        offer({ id: 1, publicationExpiresAt: '2026-10-27T11:59:59' }),
        offer({ id: 2, publicationExpiresAt: '2026-10-27T12:00:01' }),
        offer({ id: 3, publicationExpiredAt: '2026-10-20T00:00:00' }),
        offer({ id: 4, active: false }),
      ],
      NOW,
    );
    expect(options.map(o => [o.id, o.state])).toEqual([
      [2, 'ACTIVE'],
      [1, 'EXPIRED'],
      [3, 'EXPIRED'],
      [4, 'INACTIVE'],
    ]);
  });

  it('treats only a stock of zero or less as sold out; null means unlimited', () => {
    const options = toChestOfferOptions(
      [
        offer({ id: 1, availableStock: null }),
        offer({ id: 2, availableStock: 3 }),
        offer({ id: 3, availableStock: -1 }),
      ],
      NOW,
    );
    expect(options.map(o => o.soldOut)).toEqual([false, false, true]);
  });

  it('lists active offers first, then paused or expired ones, then the blocked ones, each in catalog order', () => {
    const options = toChestOfferOptions(
      [
        offer({ id: 1, itemType: 'BOOST_XP', configuration: TTL_BOOST }),
        offer({ id: 2, active: false }),
        offer({ id: 3 }),
        offer({ id: 4, configuration: null, active: false }),
        offer({ id: 5, availableStock: 0 }),
        offer({ id: 6, publicationExpiredAt: '2026-10-01T00:00:00' }),
      ],
      NOW,
    );
    expect(options.map(o => o.id)).toEqual([3, 5, 2, 6, 1, 4]);
  });

  it('leaves out item types a chest cannot hold', () => {
    const unknown = offer({ id: 9, itemType: 'BADGE' as never });
    expect(toChestOfferOptions([unknown, offer({ id: 1 })], NOW).map(o => o.id)).toEqual([1]);
  });

  it('returns an empty list for an empty catalog', () => {
    expect(toChestOfferOptions([], NOW)).toEqual([]);
  });
});

describe('savedChestPrizeBlock', () => {
  it('asks to replace only a saved copy of a boost by duration', () => {
    expect(savedChestPrizeBlock({ itemType: 'BOOST_XP', boostMode: 'TTL' })).toBe('TTL_BOOST');
    expect(savedChestPrizeBlock({ itemType: 'BOOST_COINS', boostMode: 'TTL' })).toBe('TTL_BOOST');
    expect(savedChestPrizeBlock({ itemType: 'BOOST_XP', boostMode: 'PER_EXAM' })).toBeNull();
    expect(savedChestPrizeBlock({ itemType: 'SHIELD', boostMode: null })).toBeNull();
    expect(savedChestPrizeBlock({ itemType: 'LIFE' })).toBeNull();
  });
});
