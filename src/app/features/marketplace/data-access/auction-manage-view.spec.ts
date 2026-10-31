import { TestBed } from '@angular/core/testing';

import { I18nPort } from '../../../core/i18n';
import { provideSpanishI18n } from '../../../core/i18n/i18n-testing';
import { AuctionListItem } from './auction-manage.models';
import {
  AUCTION_OPEN_NOW_AVAILABLE,
  auctionActionsFor,
  auctionIsOver,
  auctionLotName,
  auctionLotSummary,
  auctionMenuItems,
  auctionStatusFamily,
  auctionStatusGroup,
  compareAuctionsBySchedule,
  formatAuctionDateTime,
  formatAuctionDuration,
  minutesFromParts,
  partsFromMinutes,
  toAuctionCardView,
} from './auction-manage-view';

/** `dd/MM/yyyy HH:mm` a person reads, in the runner's zone, for a tpi-market UTC date-time. */
function localText(utc: string): string {
  const date = new Date(`${utc}Z`);
  const pad = (value: number): string => String(value).padStart(2, '0');
  return (
    `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}

function auction(partial: Partial<AuctionListItem>): AuctionListItem {
  return { id: 'a', status: 'DRAFT', mode: 'VISIBLE', ...partial };
}

describe('auction-manage-view', () => {
  it('counts the ended and the cancelled auctions as over', () => {
    expect(auctionIsOver('ENDED')).toBe(true);
    expect(auctionIsOver('CANCELLED')).toBe(true);
    expect(auctionIsOver('DRAFT')).toBe(false);
    expect(auctionIsOver('SCHEDULED')).toBe(false);
    expect(auctionIsOver('OPEN')).toBe(false);
  });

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

  it('does not turn typed garbage into a duration of zero', () => {
    expect(minutesFromParts('1,5', '')).toBeNull();
    expect(minutesFromParts('2', 'x')).toBeNull();
    expect(minutesFromParts('-1', '3')).toBeNull();
    expect(minutesFromParts(' 2 ', ' 3 ')).toBe(2 * 1440 + 180);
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
  it('writes a tpi-market UTC date-time as day/month/year in the local zone', () => {
    expect(formatAuctionDateTime('2026-10-28T09:05:00')).toBe(localText('2026-10-28T09:05:00'));
    expect(formatAuctionDateTime('2026-12-31T23:30:00Z')).toBe(localText('2026-12-31T23:30:00'));
    // Argentina is UTC-3 all year: 12:00 UTC is 09:00 there.
    if (new Date(2026, 9, 28).getTimezoneOffset() === 180) {
      expect(formatAuctionDateTime('2026-10-28T12:00:00')).toBe('28/10/2026 09:00');
    }
    expect(formatAuctionDateTime('not a date')).toBe('');
    expect(formatAuctionDateTime(null)).toBe('');
  });

  describe('with Spanish copy', () => {
    let i18n: I18nPort;

    beforeEach(() => {
      TestBed.configureTestingModule({ providers: [provideSpanishI18n()] });
      i18n = TestBed.inject(I18nPort);
    });

    it('draws the icon frozen in the lot, or the shape of its strength without one', () => {
      const stored = toAuctionCardView(
        i18n,
        auction({ lot: { itemType: 'SHIELD', iconShape: 4, iconVariant: 'amber' } }),
      );
      const legacy = toAuctionCardView(
        i18n,
        auction({ lot: { itemType: 'SHIELD', configuration: { charges: 2 } } }),
      );

      expect(stored.itemIcon).toEqual({ shape: 4, variant: 'amber' });
      expect(legacy.itemIcon).toEqual({ shape: 2, variant: 'default' });
    });

    it('says a duration in days and hours', () => {
      expect(formatAuctionDuration(i18n, 1440)).toBe('1 día');
      expect(formatAuctionDuration(i18n, 4320)).toBe('3 días');
      expect(formatAuctionDuration(i18n, 300)).toBe('5 h');
      expect(formatAuctionDuration(i18n, 1680)).toBe('1 día y 4 h');
      expect(formatAuctionDuration(i18n, null)).toBe('');
    });

    it('offers only the actions each state allows', () => {
      const actions = (status: AuctionListItem['status']): string[] => {
        const view = toAuctionCardView(i18n, auction({ status }));
        return (
          ['canOpenNow', 'canSchedule', 'canEdit', 'canDiscard', 'canCancel'] as const
        ).filter(action => view[action]);
      };
      // tpi-market opens a draft right away (`POST /{id}/open`), so a draft offers it.
      expect(AUCTION_OPEN_NOW_AVAILABLE).toBe(true);
      expect(actions('DRAFT')).toEqual(['canOpenNow', 'canSchedule', 'canEdit', 'canDiscard']);
      expect(actions('SCHEDULED')).toEqual(['canEdit', 'canCancel']);
      expect(actions('OPEN')).toEqual(['canCancel']);
      expect(actions('CLOSED')).toEqual([]);
      expect(actions('CANCELLED')).toEqual([]);
    });

    it('gives the card and the row the same buttons and menu for each state', () => {
      const of = (status: AuctionListItem['status'], readOnly = false): object =>
        auctionActionsFor(toAuctionCardView(i18n, auction({ status })), readOnly);

      // "Abrir ahora" comes first, before "Programar".
      expect(of('DRAFT')).toEqual({ buttons: ['openNow', 'schedule'], menu: ['edit', 'discard'] });
      expect(of('SCHEDULED')).toEqual({ buttons: ['detail', 'cancel'], menu: [] });
      expect(of('OPEN')).toEqual({ buttons: ['detail', 'cancel'], menu: [] });
      expect(of('CLOSED')).toEqual({ buttons: ['detail'], menu: [] });
      expect(of('CANCELLED')).toEqual({ buttons: ['detail'], menu: [] });
      // A read-only professor only opens the detail, even of a draft.
      expect(of('DRAFT', true)).toEqual({ buttons: ['detail'], menu: [] });
      // A draft that cannot open now (the flag off) keeps only "Programar".
      expect(
        auctionActionsFor({ canOpenNow: false, canSchedule: true, canCancel: false }, false),
      ).toEqual({ buttons: ['schedule'], menu: ['edit', 'discard'] });
    });

    it('names the menu entries, the discard one as destructive', () => {
      expect(auctionMenuItems(i18n, ['edit', 'discard'])).toEqual([
        { id: 'edit', label: 'Editar' },
        { id: 'discard', label: 'Descartar borrador', danger: true },
      ]);
      expect(auctionMenuItems(i18n, [])).toEqual([]);
    });

    it('hides the bids of a blind auction until it ends', () => {
      const open = toAuctionCardView(
        i18n,
        auction({ status: 'OPEN', mode: 'BLIND', bestBid: 300, endsAt: '2026-10-30T18:00:00' }),
      );
      expect(open.bidAmount).toBeNull();
      expect(open.bidText).toBe('Oculta hasta el cierre');
      // The countdown gets the instant with its zone, so it does not read the UTC digits as local.
      expect(open.endsAt).toBe('2026-10-30T18:00:00.000Z');

      const visible = toAuctionCardView(
        i18n,
        auction({ status: 'OPEN', mode: 'VISIBLE', bestBid: 300, inFinalPhase: true }),
      );
      expect(visible.bidAmount).toBe(300);
      expect(visible.bidLabel).toBe('Última oferta visible');
      expect(visible.inFinalPhase).toBe(true);

      // Once it has ended, staff get the winning bid of a blind auction too.
      const ended = toAuctionCardView(
        i18n,
        auction({ status: 'CLOSED', mode: 'BLIND', bestBid: 300, endsAt: '2026-10-30T18:00:00' }),
      );
      expect(ended.bidHidden).toBe(false);
      expect(ended.bidAmount).toBe(300);
      expect(ended.bidLabel).toBe('Oferta ganadora');
      const settling = toAuctionCardView(
        i18n,
        auction({ status: 'EVALUATING_WINNER', mode: 'BLIND', bestBid: 300 }),
      );
      expect(settling.bidAmount).toBe(300);
      const deserted = toAuctionCardView(
        i18n,
        auction({ status: 'MARKED_DESERTED', mode: 'BLIND' }),
      );
      expect(deserted.bidAmount).toBeNull();
      expect(deserted.bidText).toBe('Nadie ofertó');
      expect(open.bidHidden).toBe(true);
    });

    it('labels the winning bid of a closed auction and an auction nobody bid on', () => {
      const closed = toAuctionCardView(
        i18n,
        auction({ status: 'CLOSED', bestBid: 500, endsAt: '2026-10-15T18:00:00' }),
      );
      expect(closed.bidLabel).toBe('Oferta ganadora');
      expect(closed.bidAmount).toBe(500);
      expect(closed.timeText).toBe(`Cerró el ${localText('2026-10-15T18:00:00')}`);
      expect(closed.endsAt).toBeNull();

      expect(toAuctionCardView(i18n, auction({ status: 'MARKED_DESERTED' })).bidText).toBe(
        'Nadie ofertó',
      );
    });

    it('says when an auction that is not running opens, or that it has no date', () => {
      expect(
        toAuctionCardView(
          i18n,
          auction({ status: 'SCHEDULED', scheduledStartAt: '2026-10-28T09:00:00' }),
        ).timeText,
      ).toBe(`Abre el ${localText('2026-10-28T09:00:00')}`);
      expect(toAuctionCardView(i18n, auction({ status: 'DRAFT' })).timeText).toBe('Sin programar');
    });

    it('names the lot, then its type, then a generic name', () => {
      const named = (lot: AuctionListItem['lot']): string =>
        toAuctionCardView(i18n, auction({ lot })).name;
      expect(named({ templateId: 't', itemType: 'SHIELD', name: 'Escudo del final' })).toBe(
        'Escudo del final',
      );
      expect(named({ templateId: 't', itemType: 'SHIELD', name: '  ' })).toBe('Escudo');
      expect(named(undefined)).toBe('Lote sin nombre');
    });

    it('never falls back to the internal template id for the lot name', () => {
      expect(auctionLotName(i18n, { templateId: 'tpl-123', name: '  ' })).toBe('Lote sin nombre');
      expect(auctionLotName(i18n, { templateId: 'tpl-123', itemType: 'SHIELD', name: '' })).toBe(
        'Escudo',
      );
      expect(auctionLotName(i18n, { templateId: 'tpl-123', name: 'Escudo del final' })).toBe(
        'Escudo del final',
      );
    });

    it('shows the base and the minimum raise only when they apply', () => {
      const visible = toAuctionCardView(
        i18n,
        auction({ mode: 'VISIBLE', baseAmount: 1200, minIncrement: 50 }),
      );
      expect(visible.baseAmount).toBe(1200);
      expect(visible.minIncrement).toBe(50);
      expect(visible.baseText).toBe('Base: 1.200');
      expect(visible.incrementText).toBe('+50 por puja');

      const blind = toAuctionCardView(i18n, auction({ mode: 'BLIND', minIncrement: 50 }));
      expect(blind.baseAmount).toBeNull();
      expect(blind.minIncrement).toBeNull();
      expect(blind.baseText).toBe('Sin base');
      expect(blind.incrementText).toBe('');
    });
  });
});
