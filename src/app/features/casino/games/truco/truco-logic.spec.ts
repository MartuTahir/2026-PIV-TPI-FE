import { describe, expect, it } from 'vitest';

import { TrucoSeat, TrucoTable, TrucoTableCard } from '../../data-access/casino-play.models';
import {
  cardsRemainingForSeat,
  computeTrucoPotDisplay,
  groupLegalActions,
  groupTricks,
  initialTrucoTableState,
  myTeamOf,
  normalizeInviteCode,
  reduceTrucoTable,
  relativeSeatPositions,
  spanishCardParts,
  teamOfSeat,
  teamScoresForViewer,
  trucoActionLabelKey,
  trucoCallBubbleKey,
  trucoCardStrength,
  trucoSeatCount,
  validateInviteCode,
} from './truco-logic';

function makeTable(overrides: Partial<TrucoTable> = {}): TrucoTable {
  return {
    tableId: 10,
    roomId: 5,
    phase: 'PLAYING',
    phaseDeadline: '2026-11-20T01:05:00Z',
    version: 1,
    inviteCode: 'AB12CD34',
    seats: [
      { seatNo: 1, team: 0, studentId: 's1' },
      { seatNo: 2, team: 1, studentId: 's2' },
    ],
    mySeat: 1,
    match: null,
    ...overrides,
  };
}

describe('truco-logic', () => {
  describe('team and seat mapping', () => {
    it('maps mode to seat count and odd/even seats to teams 0/1', () => {
      expect(trucoSeatCount('ONE_VS_ONE')).toBe(2);
      expect(trucoSeatCount('TWO_VS_TWO')).toBe(4);
      expect(trucoSeatCount('THREE_VS_THREE')).toBe(6);

      expect(teamOfSeat(1)).toBe(0);
      expect(teamOfSeat(2)).toBe(1);
      expect(teamOfSeat(3)).toBe(0);
      expect(teamOfSeat(4)).toBe(1);
      expect(teamOfSeat(5)).toBe(0);
      expect(teamOfSeat(6)).toBe(1);
    });

    it('resolves viewer team and orients scores as Nosotros / Ellos', () => {
      expect(myTeamOf(makeTable({ mySeat: 1 }))).toBe(0);
      expect(myTeamOf(makeTable({ mySeat: 2 }))).toBe(1);
      expect(myTeamOf(makeTable({ mySeat: null }))).toBeNull();
      expect(myTeamOf(null)).toBeNull();

      expect(teamScoresForViewer([12, 9], 0)).toEqual({
        us: 12,
        them: 9,
        usTeam: 0,
        themTeam: 1,
      });
      expect(teamScoresForViewer([12, 9], 1)).toEqual({
        us: 9,
        them: 12,
        usTeam: 1,
        themTeam: 0,
      });
    });

    it('rotates 2-seat, 4-seat, and 6-seat tables so the viewer always sits at bottom', () => {
      const twoSeats: TrucoSeat[] = [
        { seatNo: 1, team: 0, studentId: 'a' },
        { seatNo: 2, team: 1, studentId: 'b' },
      ];
      const rel2 = relativeSeatPositions(2, 2, twoSeats);
      expect(rel2.map(s => [s.seatNo, s.slot, s.isMe, s.isTeammate])).toEqual([
        [2, 'bottom', true, false],
        [1, 'top', false, false],
      ]);

      const fourSeats: TrucoSeat[] = [
        { seatNo: 1, team: 0, studentId: 'a' },
        { seatNo: 2, team: 1, studentId: 'b' },
        { seatNo: 3, team: 0, studentId: 'c' },
      ];
      const rel4 = relativeSeatPositions(4, 3, fourSeats);
      expect(rel4.map(s => [s.seatNo, s.slot, s.isMe, s.isTeammate, s.occupied])).toEqual([
        [3, 'bottom', true, false, true],
        [4, 'left', false, false, false],
        [1, 'top', false, true, true],
        [2, 'right', false, false, true],
      ]);

      const rel6 = relativeSeatPositions(6, 5, []);
      expect(rel6.map(s => [s.seatNo, s.slot, s.isTeammate])).toEqual([
        [5, 'bottom', false],
        [6, 'bottom-left', false],
        [1, 'top-left', true],
        [2, 'top', false],
        [3, 'top-right', true],
        [4, 'bottom-right', false],
      ]);
    });

    it('counts remaining cards per seat from played table cards', () => {
      const cards: TrucoTableCard[] = [
        { trick: 1, seatNo: 1, card: '1E' },
        { trick: 1, seatNo: 2, card: '7O' },
        { trick: 2, seatNo: 1, card: '3C' },
      ];
      expect(cardsRemainingForSeat(1, cards)).toBe(1);
      expect(cardsRemainingForSeat(2, cards)).toBe(2);
      expect(cardsRemainingForSeat(3, cards)).toBe(3);
    });
  });

  describe('card hierarchy and trick grouping', () => {
    it('matches the official Spanish truco strength ladder', () => {
      expect(trucoCardStrength('1E')).toBe(14);
      expect(trucoCardStrength('1B')).toBe(13);
      expect(trucoCardStrength('7E')).toBe(12);
      expect(trucoCardStrength('7O')).toBe(11);
      expect(trucoCardStrength('3C')).toBe(trucoCardStrength('3E'));
      expect(trucoCardStrength('1C')).toBe(trucoCardStrength('1O'));
      expect(trucoCardStrength('7C')).toBe(trucoCardStrength('7B'));
      expect(trucoCardStrength('4O')).toBe(1);
      expect(trucoCardStrength('9E')).toBe(0);
    });

    it('groups cards by trick and identifies winning cards and parda ties', () => {
      const cards: TrucoTableCard[] = [
        { trick: 1, seatNo: 1, card: '3E' },
        { trick: 1, seatNo: 2, card: '3O' },
        { trick: 2, seatNo: 1, card: '7E' },
        { trick: 2, seatNo: 2, card: '7O' },
        { trick: 3, seatNo: 1, card: '12B' },
      ];

      const tricks = groupTricks(cards, 2);
      expect(tricks).toHaveLength(3);

      // Trick 1: cross-team tie (parda)
      expect(tricks[0].complete).toBe(true);
      expect(tricks[0].isParda).toBe(true);
      expect(tricks[0].winningTeam).toBeNull();
      expect(tricks[0].cards.every(c => !c.isWinner)).toBe(true);

      // Trick 2: 7E beats 7O
      expect(tricks[1].complete).toBe(true);
      expect(tricks[1].isParda).toBe(false);
      expect(tricks[1].winningTeam).toBe(0);
      expect(tricks[1].winningSeatNo).toBe(1);
      expect(tricks[1].cards.map(c => c.isWinner)).toEqual([true, false]);

      // Trick 3: in progress
      expect(tricks[2].complete).toBe(false);
      expect(tricks[2].cards[0].isWinner).toBe(true);
    });

    it('awards the trick to the team when two teammates tie on the highest card', () => {
      const cards: TrucoTableCard[] = [
        { trick: 1, seatNo: 1, card: '3E' },
        { trick: 1, seatNo: 2, card: '12O' },
        { trick: 1, seatNo: 3, card: '3C' },
        { trick: 1, seatNo: 4, card: '4B' },
      ];

      const [trick] = groupTricks(cards, 4);
      expect(trick.complete).toBe(true);
      expect(trick.isParda).toBe(false);
      expect(trick.winningTeam).toBe(0);
      expect(trick.winningSeatNo).toBe(1);
      expect(trick.cards.map(c => c.isWinner)).toEqual([true, false, true, false]);
    });
  });

  describe('legal action grouping and labels', () => {
    it('partitions legal actions into response, envido, truco, play-card, and mazo in canonical order', () => {
      const grouped = groupLegalActions([
        'MAZO',
        'TRUCO',
        'FALTA_ENVIDO',
        'ENVIDO',
        'PLAY_CARD',
        'REAL_ENVIDO',
      ]);

      expect(grouped.canPlayCard).toBe(true);
      expect(grouped.canMazo).toBe(true);
      expect(grouped.response).toEqual([]);
      expect(grouped.envido).toEqual(['ENVIDO', 'REAL_ENVIDO', 'FALTA_ENVIDO']);
      expect(grouped.truco).toEqual(['TRUCO']);
      expect(grouped.hasAnyAction).toBe(true);
    });

    it('surfaces response buttons and raises during a pending call', () => {
      const grouped = groupLegalActions(['NO_QUIERO', 'QUIERO', 'RETRUCO', 'FLOR']);
      expect(grouped.canPlayCard).toBe(false);
      expect(grouped.canMazo).toBe(false);
      expect(grouped.response).toEqual(['QUIERO', 'NO_QUIERO']);
      expect(grouped.envido).toEqual(['FLOR']);
      expect(grouped.truco).toEqual(['RETRUCO']);
    });

    it('maps action label keys, call bubble keys, and Spanish card parts', () => {
      expect(trucoActionLabelKey('VALE_CUATRO')).toBe('casino.truco.actions.valeCuatro');
      expect(trucoCallBubbleKey('RETRUCO')).toBe('casino.truco.calls.retruco');
      expect(spanishCardParts('7O')).toEqual({
        code: '7O',
        number: 7,
        suit: 'O',
        suitKey: 'casino.truco.suits.oros',
      });
      expect(spanishCardParts('8E')).toBeNull();
    });
  });

  describe('table reducer (version ordering)', () => {
    it('accepts strictly newer versions and ignores stale or duplicate versions for the same table', () => {
      let state = initialTrucoTableState();
      const v3 = makeTable({ tableId: 10, version: 3 });
      const v2 = makeTable({ tableId: 10, version: 2 });
      const v3Dup = makeTable({ tableId: 10, version: 3, phase: 'WAITING' });
      const v4 = makeTable({ tableId: 10, version: 4 });

      state = reduceTrucoTable(state, v3);
      expect(state.table).toBe(v3);
      expect(state.highestVersion).toBe(3);

      // Out-of-order older version is ignored
      const afterStale = reduceTrucoTable(state, v2);
      expect(afterStale).toBe(state);

      // Duplicate version is ignored unless forced
      expect(reduceTrucoTable(state, v3Dup)).toBe(state);
      expect(reduceTrucoTable(state, v3Dup, { force: true }).table).toBe(v3Dup);

      // Higher version advances state
      const afterNewer = reduceTrucoTable(state, v4);
      expect(afterNewer.table).toBe(v4);
      expect(afterNewer.highestVersion).toBe(4);
    });

    it('resets version tracking when switching to a different tableId', () => {
      const first = reduceTrucoTable(
        initialTrucoTableState(),
        makeTable({ tableId: 10, version: 12 }),
      );
      const nextTable = makeTable({ tableId: 11, version: 1 });
      const switched = reduceTrucoTable(first, nextTable);
      expect(switched.table).toBe(nextTable);
      expect(switched.highestVersion).toBe(1);
    });
  });

  describe('join code validation', () => {
    it('normalizes whitespace, hyphens, lowercase, and max length 8', () => {
      expect(normalizeInviteCode(' ab12-cd34 ')).toBe('AB12CD34');
      expect(normalizeInviteCode('ab12cd34999')).toBe('AB12CD34');
    });

    it('classifies empty, invalid characters, too-short, and valid 8-char codes', () => {
      expect(validateInviteCode('')).toBe('empty');
      expect(validateInviteCode('   ')).toBe('empty');
      expect(validateInviteCode('AB12')).toBe('tooShort');
      expect(validateInviteCode('AB12$D34')).toBe('invalidChars');
      expect(validateInviteCode('ab12cd34')).toBe('valid');
      expect(validateInviteCode('Z9K0M1Q8')).toBe('valid');
    });
  });

  describe('pot display calculation', () => {
    it('computes gross pot, ceiling commission, and floor per-winner share', () => {
      expect(computeTrucoPotDisplay(10, 'ONE_VS_ONE', 0)).toEqual({
        playersPerTeam: 1,
        grossPot: 10,
        commission: 0,
        netPot: 10,
        perWinnerGain: 10,
        perWinnerTotal: 20,
      });

      // 2vs2, stake 25 => losing team puts 50; 5% commission => ceil(2.5) = 3; net 47; per winner floor(47/2) = 23
      expect(computeTrucoPotDisplay(25, 'TWO_VS_TWO', 5)).toEqual({
        playersPerTeam: 2,
        grossPot: 50,
        commission: 3,
        netPot: 47,
        perWinnerGain: 23,
        perWinnerTotal: 48,
      });
    });
  });
});
