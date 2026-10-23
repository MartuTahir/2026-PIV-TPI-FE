import { TestBed } from '@angular/core/testing';

import { I18nPort } from '../../../core/i18n';
import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import { AuctionListItem } from './auction-manage.models';
import {
  auctionLotSummary,
  auctionStatusFamily,
  auctionStatusGroup,
  compareAuctionsBySchedule,
  minutesFromParts,
  partsFromMinutes,
} from './auction-manage-view';

function auction(partial: Partial<AuctionListItem>): AuctionListItem {
  return { id: 'a', status: 'DRAFT', mode: 'VISIBLE', ...partial };
}

describe('auction-manage-view', () => {
  it('groups the settlement steps with the closed and deserted auctions as ended', () => {
    expect(auctionStatusGroup('DRAFT')).toBe('DRAFT');
    expect(auctionStatusGroup('SCHEDULED')).toBe('SCHEDULED');
    expect(auctionStatusGroup('OPEN')).toBe('OPEN');
    expect(auctionStatusGroup('CANCELLED')).toBe('CANCELLED');
    for (const status of [
      'EVALUATING_WINNER',
      'CREDITING_ITEM',
      'CONFIRMING_LEDGER',
      'RELEASING_LOSERS',
      'CLOSED',
      'MARKED_DESERTED',
      'FAILED_SETTLEMENT',
    ] as const) {
      expect(auctionStatusGroup(status)).toBe('ENDED');
    }
  });

  it('maps every status to one shared status family', () => {
    expect(auctionStatusFamily('OPEN')).toBe('running');
    expect(auctionStatusFamily('CLOSED')).toBe('done');
    expect(auctionStatusFamily('EVALUATING_WINNER')).toBe('attention');
    expect(auctionStatusFamily('CANCELLED')).toBe('failed');
    expect(auctionStatusFamily('FAILED_SETTLEMENT')).toBe('failed');
    expect(auctionStatusFamily('DRAFT')).toBe('idle');
    expect(auctionStatusFamily('SCHEDULED')).toBe('idle');
    expect(auctionStatusFamily('MARKED_DESERTED')).toBe('idle');
  });

  it('puts the auctions next to open or close first, then drafts, then the ended ones', () => {
    const list = [
      auction({ id: 'draft', status: 'DRAFT' }),
      auction({ id: 'ended', status: 'CLOSED', endsAt: '2026-10-15T18:00:00' }),
      auction({ id: 'scheduled', status: 'SCHEDULED', scheduledStartAt: '2026-10-28T09:00:00' }),
      auction({ id: 'open-late', status: 'OPEN', endsAt: '2026-10-22T20:00:00' }),
      auction({ id: 'open-soon', status: 'OPEN', endsAt: '2026-10-21T16:00:00' }),
      auction({ id: 'ended-last', status: 'CANCELLED', endsAt: '2026-10-20T10:00:00' }),
    ];
    expect([...list].sort(compareAuctionsBySchedule).map(item => item.id)).toEqual([
      'open-soon',
      'open-late',
      'scheduled',
      'draft',
      'ended-last',
      'ended',
    ]);
  });

  it('splits and joins a duration in days and hours', () => {
    expect(partsFromMinutes(4320)).toEqual({ days: 3, hours: 0 });
    expect(partsFromMinutes(1500)).toEqual({ days: 1, hours: 1 });
    expect(minutesFromParts('3', '0')).toBe(4320);
    expect(minutesFromParts('', '5')).toBe(300);
    expect(minutesFromParts('', '')).toBeNull();
  });

  describe('lot summary', () => {
    let i18n: I18nPort;

    beforeEach(() => {
      TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
      i18n = TestBed.inject(I18nPort);
    });

    it('says the charges and where a shield applies', () => {
      expect(
        auctionLotSummary(i18n, {
          itemType: 'SHIELD',
          configuration: { charges: 2, applicableChallenges: 'THEORETICAL_ONLY' },
        }),
      ).toBe('Cargas: 2 · Solo teóricos');
    });

    it('says the multiplier and how a booster is delivered', () => {
      expect(
        auctionLotSummary(i18n, {
          itemType: 'BOOST_COINS',
          configuration: { multiplier: 1.5, boostMode: 'TTL', durationMinutes: 120 },
        }),
      ).toBe('x1,5 · Por tiempo: 120 min');
      expect(
        auctionLotSummary(i18n, {
          itemType: 'BOOST_XP',
          configuration: {
            multiplier: 2,
            boostMode: 'PER_EXAM',
            attempts: 1,
            consumptionRule: 'CONSUME_ON_PASS_ONLY',
          },
        }),
      ).toBe('x2 · Por intento: 1 · Solo si aprueba');
    });

    it('says nothing for a lot without configuration', () => {
      expect(auctionLotSummary(i18n, undefined)).toBe('');
    });
  });
});
