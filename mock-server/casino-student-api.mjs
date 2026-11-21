/**
 * In-memory mock of the tpi-market student casino endpoints for local development & QA ONLY.
 *
 * Mirrors tpi-market/docs/app_doc/features/casino.md (sections 1-5, snake_case wire):
 *   GET    /api/market/courses/:courseId/casino/rooms
 *   GET    /api/market/courses/:courseId/casino/rooms/:roomId
 *   GET    /api/market/courses/:courseId/casino/me/rounds
 *   POST   /api/market/courses/:courseId/casino/rooms/:roomId/sessions
 *   GET    /api/market/courses/:courseId/casino/sessions
 *   GET    /api/market/courses/:courseId/casino/sessions/:sessionId
 *   POST   /api/market/courses/:courseId/casino/sessions/:sessionId/cash-out
 *   POST   /api/market/courses/:courseId/casino/sessions/:sessionId/roulette/spins
 *   POST   /api/market/courses/:courseId/casino/sessions/:sessionId/blackjack/seat
 *   DELETE /api/market/courses/:courseId/casino/sessions/:sessionId/blackjack/seat
 *   GET    /api/market/courses/:courseId/casino/tables/:tableId
 *   GET    /api/market/courses/:courseId/casino/tables/:tableId/stream
 *   POST   /api/market/courses/:courseId/casino/sessions/:sessionId/blackjack/bets
 *   POST   /api/market/courses/:courseId/casino/sessions/:sessionId/blackjack/actions
 *   POST   /api/market/courses/:courseId/casino/sessions/:sessionId/truco/seat
 *   DELETE /api/market/courses/:courseId/casino/sessions/:sessionId/truco/seat
 *   GET    /api/market/courses/:courseId/casino/sessions/:sessionId/truco/table
 *   GET    /api/market/courses/:courseId/casino/sessions/:sessionId/truco/stream
 *   POST   /api/market/courses/:courseId/casino/sessions/:sessionId/truco/actions
 *   POST   /api/market/courses/:courseId/casino/sessions/:sessionId/truco/abandon
 *
 * State lives in memory and resets on server restart.
 */
import { randomInt, randomUUID } from 'node:crypto';

const DEFAULT_DEMO_COURSES = new Set(['c-active', 'course-1']);

const ROULETTE_REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

const FRENCH_RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K'];
const FRENCH_SUITS = ['S', 'H', 'D', 'C'];

const SPANISH_SUITS = ['E', 'B', 'O', 'C'];
const SPANISH_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12];
const TRUCO_LADDER = [
  ['4'],
  ['5'],
  ['6'],
  ['7C', '7B'],
  ['10'],
  ['11'],
  ['12'],
  ['1C', '1O'],
  ['2'],
  ['3'],
  ['7O'],
  ['7E'],
  ['1B'],
  ['1E'],
];

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const DEMO_ROOMS = [
  {
    room_id: 1,
    game: 'ROULETTE',
    name: 'Ruleta Europea',
    opens_at: null,
    closes_at: null,
    open_now: true,
    sessions_per_day: 10,
    turn_timeout_seconds: 60,
    idle_timeout_seconds: 600,
    config: {
      min_buy_in: 10,
      max_buy_in: 200,
      max_cash_out: 600,
      min_bet: 1,
      max_bet_per_spin: 50,
      max_bet_by_type: { STRAIGHT: 10 },
      payout_by_type: {
        STRAIGHT: 35,
        RED: 1,
        BLACK: 1,
        EVEN: 1,
        ODD: 1,
        LOW: 1,
        HIGH: 1,
        DOZEN: 2,
        COLUMN: 2,
      },
    },
  },
  {
    room_id: 2,
    game: 'BLACKJACK',
    name: 'Blackjack Clásico',
    opens_at: null,
    closes_at: null,
    open_now: true,
    sessions_per_day: 10,
    turn_timeout_seconds: 30,
    idle_timeout_seconds: 600,
    config: {
      min_buy_in: 10,
      max_buy_in: 200,
      max_cash_out: 600,
      min_bet: 1,
      max_bet: 50,
      seats: 5,
      blackjack_payout: 'THREE_TO_TWO',
      allow_double: true,
      allow_split: true,
      allow_insurance: true,
      dealer_hits_soft_17: false,
      decks: 4,
      betting_window_seconds: 6,
    },
  },
  {
    room_id: 3,
    game: 'TRUCO',
    name: 'Truco 1 vs 1',
    opens_at: null,
    closes_at: null,
    open_now: true,
    sessions_per_day: 10,
    turn_timeout_seconds: 30,
    idle_timeout_seconds: 600,
    config: {
      mode: 'ONE_VS_ONE',
      points: 15,
      with_flor: false,
      stake: 10,
      commission_percent: 0,
      wait_seconds: 300,
      disconnect_tolerance_seconds: 120,
    },
  },
];

function sendProblem(res, status, slug, detail, extra = {}) {
  res.status(status).json({
    type: `https://tpi.utn.edu.ar/errors/${slug}`,
    title: slug,
    status,
    detail,
    instance: '',
    request_id: randomUUID(),
    ...extra,
  });
}

function springPagedModel(items, rawPage, rawSize, defaultSize = 20) {
  const page = Math.max(0, Number.parseInt(String(rawPage ?? 0), 10) || 0);
  const size = Math.max(
    1,
    Math.min(100, Number.parseInt(String(rawSize ?? defaultSize), 10) || defaultSize),
  );
  const totalElements = items.length;
  const totalPages = totalElements === 0 ? 0 : Math.ceil(totalElements / size);
  const content = items.slice(page * size, (page + 1) * size);
  return {
    content,
    page: {
      size,
      number: page,
      total_elements: totalElements,
      total_pages: totalPages,
    },
  };
}

function isoAfterMs(ms) {
  return new Date(Date.now() + ms).toISOString();
}

function shuffle(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function generateInviteCode() {
  let out = '';
  for (let i = 0; i < 8; i++) {
    out += INVITE_ALPHABET[randomInt(INVITE_ALPHABET.length)];
  }
  return out;
}

// --- Roulette engine --------------------------------------------------------

function rouletteColorOf(number) {
  if (number === 0) return 'GREEN';
  return ROULETTE_REDS.has(number) ? 'RED' : 'BLACK';
}

function rouletteBetWins(bet, number) {
  if (bet.type === 'STRAIGHT') return number === bet.selection;
  if (number === 0) return false;
  switch (bet.type) {
    case 'RED':
      return ROULETTE_REDS.has(number);
    case 'BLACK':
      return !ROULETTE_REDS.has(number);
    case 'EVEN':
      return number % 2 === 0;
    case 'ODD':
      return number % 2 === 1;
    case 'LOW':
      return number <= 18;
    case 'HIGH':
      return number > 18;
    case 'DOZEN':
      return Math.floor((number - 1) / 12) + 1 === bet.selection;
    case 'COLUMN':
      return ((number - 1) % 3) + 1 === bet.selection;
    default:
      return false;
  }
}

function validateRouletteBets(rawBets, config, chips) {
  if (!Array.isArray(rawBets) || rawBets.length === 0 || rawBets.length > 50) {
    return { ok: false, detail: 'Hacé al menos una apuesta válida.' };
  }
  const limit = Math.min(config.max_bet_per_spin, chips);
  let total = 0;
  const bySpot = new Map();
  const normalized = [];

  for (const raw of rawBets) {
    if (!raw || typeof raw !== 'object') {
      return { ok: false, detail: 'Apuesta inválida.' };
    }
    const { type, amount } = raw;
    const selection = raw.selection === undefined ? null : raw.selection;
    const payout = config.payout_by_type?.[type];
    if (typeof type !== 'string' || payout === undefined) {
      return { ok: false, detail: 'Ese tipo de apuesta no está habilitado en la sala.' };
    }
    if (type === 'STRAIGHT') {
      if (!Number.isInteger(selection) || selection < 0 || selection > 36) {
        return { ok: false, detail: 'Número fuera de rango (0 a 36).' };
      }
    } else if (type === 'DOZEN' || type === 'COLUMN') {
      if (!Number.isInteger(selection) || selection < 1 || selection > 3) {
        return { ok: false, detail: 'Selección fuera de rango (1 a 3).' };
      }
    } else if (selection !== null) {
      return { ok: false, detail: 'Esta apuesta no lleva selección.' };
    }
    if (!Number.isInteger(amount) || amount < config.min_bet) {
      return { ok: false, detail: `Cada apuesta debe ser de al menos ${config.min_bet} fichas.` };
    }
    if (amount > limit - total) {
      return { ok: false, detail: 'El total apostado supera el máximo del giro o tus fichas.' };
    }
    total += amount;
    const key = `${type}:${selection}`;
    const stacked = (bySpot.get(key) ?? 0) + amount;
    bySpot.set(key, stacked);
    const typeCap = config.max_bet_by_type?.[type];
    if (typeCap !== undefined && stacked > typeCap) {
      return { ok: false, detail: `Las apuestas ${type} superan el máximo de ${typeCap} fichas.` };
    }
    normalized.push({ type, selection, amount });
  }
  return { ok: true, bets: normalized, total };
}

// --- Blackjack engine -------------------------------------------------------

function createFrenchShoe(decks) {
  const cards = [];
  for (let d = 0; d < decks; d++) {
    for (const suit of FRENCH_SUITS) {
      for (const rank of FRENCH_RANKS) {
        cards.push(`${rank}${suit}`);
      }
    }
  }
  return shuffle(cards);
}

function frenchCardPoints(card) {
  const rank = card[0];
  if (rank === 'A') return 1;
  if (rank === 'T' || rank === 'J' || rank === 'Q' || rank === 'K') return 10;
  return Number.parseInt(rank, 10);
}

function handEval(cards) {
  let hard = 0;
  let aces = 0;
  for (const c of cards) {
    if (c[0] === 'A') aces++;
    hard += frenchCardPoints(c);
  }
  const soft = aces > 0 && hard + 10 <= 21;
  const total = soft ? hard + 10 : hard;
  return { total, soft, bust: total > 21, natural21: cards.length === 2 && total === 21 };
}

function isHandNatural(hand) {
  return !hand.from_split && hand.cards.length === 2 && handEval(hand.cards).total === 21;
}

function blackjackTurnSeat(round) {
  if (!round || round.phase !== 'PLAYING') return null;
  for (const seat of round.seats) {
    if (seat.voided) continue;
    if (seat.hands.some(h => !h.done)) return seat;
  }
  return null;
}

function blackjackCurrentHandIndex(seat) {
  return seat.hands.findIndex(h => !h.done);
}

function blackjackLegalActions(round, config) {
  const seat = blackjackTurnSeat(round);
  if (!seat) return [];
  const idx = blackjackCurrentHandIndex(seat);
  if (idx < 0) return [];
  const hand = seat.hands[idx];
  const actions = ['HIT', 'STAND'];
  const twoCards = hand.cards.length === 2;
  if (config.allow_double && twoCards) actions.push('DOUBLE');
  if (
    config.allow_split &&
    twoCards &&
    seat.hands.length === 1 &&
    hand.cards[0][0] === hand.cards[1][0]
  ) {
    actions.push('SPLIT');
  }
  if (
    config.allow_insurance &&
    !seat.acted &&
    round.dealer_cards.length > 0 &&
    round.dealer_cards[0][0] === 'A' &&
    seat.bet >= 2
  ) {
    actions.push('INSURANCE');
  }
  return actions;
}

function settleBlackjackHand(hand, dealerTotal, dealerBust, dealerBlackjack, config, handIndex) {
  const ev = handEval(hand.cards);
  const natural = isHandNatural(hand);

  if (dealerBlackjack) {
    if (handIndex === 0) {
      if (natural) return { outcome: 'PUSH', returned: hand.bet };
      const extraFromDouble = hand.doubled ? Math.floor(hand.bet / 2) : 0;
      return { outcome: 'LOSE', returned: extraFromDouble };
    }
    return { outcome: 'PUSH', returned: hand.bet };
  }

  if (ev.bust) return { outcome: 'BUST', returned: 0 };
  if (natural) {
    const win =
      config.blackjack_payout === 'SIX_TO_FIVE'
        ? Math.floor((hand.bet * 6) / 5)
        : Math.floor((hand.bet * 3) / 2);
    return { outcome: 'BLACKJACK', returned: hand.bet + win };
  }
  if (dealerBust || ev.total > dealerTotal) return { outcome: 'WIN', returned: hand.bet * 2 };
  if (ev.total === dealerTotal) return { outcome: 'PUSH', returned: hand.bet };
  return { outcome: 'LOSE', returned: 0 };
}

// --- Truco engine -----------------------------------------------------------

function createSpanishDeck() {
  const cards = [];
  for (const suit of SPANISH_SUITS) {
    for (const num of SPANISH_NUMBERS) {
      cards.push(`${num}${suit}`);
    }
  }
  return shuffle(cards);
}

function trucoTeamOf(seatNo) {
  return seatNo % 2 === 0 ? 1 : 0;
}

function trucoStrength(code) {
  const num = code.slice(0, -1);
  for (let i = 0; i < TRUCO_LADDER.length; i++) {
    if (TRUCO_LADDER[i].includes(code) || TRUCO_LADDER[i].includes(num)) return i + 1;
  }
  return 0;
}

function trucoEnvidoValue(code) {
  const num = Number.parseInt(code.slice(0, -1), 10);
  return num < 10 ? num : 0;
}

function trucoEnvidoPoints(cards) {
  let best = 0;
  for (let i = 0; i < cards.length; i++) {
    const v1 = trucoEnvidoValue(cards[i]);
    if (v1 > best) best = v1;
    const s1 = cards[i].slice(-1);
    for (let j = i + 1; j < cards.length; j++) {
      if (s1 === cards[j].slice(-1)) {
        const sum = 20 + v1 + trucoEnvidoValue(cards[j]);
        if (sum > best) best = sum;
      }
    }
  }
  return best;
}

function createTrucoMatch(points, seats = 2) {
  const match = {
    points,
    seats,
    scores: [0, 0],
    hand_no: 1,
    mano_seat: 1,
    finished: false,
    winner_team: null,
    dealt: {},
    hands: {},
    table: [],
    tricks: [],
    trick_leader: 1,
    turn: 1,
    truco_value: 1,
    truco_owner: -1,
    truco_call: 0,
    truco_caller: 0,
    envido_calls: [],
    envido_caller: 0,
    envido_pending: false,
    envido_closed: false,
    envido_points: 0,
    envido_seat: 0,
  };
  dealTrucoHand(match);
  return match;
}

function dealTrucoHand(match) {
  const deck = createSpanishDeck();
  match.dealt = {};
  match.hands = {};
  for (let s = 1; s <= match.seats; s++) {
    const three = deck.splice(0, 3);
    match.dealt[s] = [...three];
    match.hands[s] = [...three];
  }
  match.table = [];
  match.tricks = [];
  match.trick_leader = match.mano_seat;
  match.turn = match.mano_seat;
  match.truco_value = 1;
  match.truco_owner = -1;
  match.truco_call = 0;
  match.truco_caller = 0;
  match.envido_calls = [];
  match.envido_caller = 0;
  match.envido_pending = false;
  match.envido_closed = false;
  match.envido_points = 0;
  match.envido_seat = 0;
}

function trucoNextSeat(match, seatNo) {
  return (seatNo % match.seats) + 1;
}

function trucoCurrentSeat(match) {
  if (match.finished) return null;
  if (match.envido_pending) return trucoNextSeat(match, match.envido_caller);
  if (match.truco_call > 0) return trucoNextSeat(match, match.truco_caller);
  return match.turn;
}

function trucoCallOfValue(val) {
  if (val === 2) return 'TRUCO';
  if (val === 3) return 'RETRUCO';
  return 'VALE_CUATRO';
}

function trucoValueOfCall(action) {
  if (action === 'TRUCO') return 2;
  if (action === 'RETRUCO') return 3;
  return 4;
}

function trucoEnvidoRaises(match) {
  const calls = match.envido_calls;
  if (calls.includes('FALTA_ENVIDO')) return [];
  const out = [];
  const envidoCount = calls.filter(c => c === 'ENVIDO').length;
  const hasReal = calls.includes('REAL_ENVIDO');
  if (!hasReal && envidoCount < 2) out.push('ENVIDO');
  if (!hasReal) out.push('REAL_ENVIDO');
  out.push('FALTA_ENVIDO');
  return out;
}

function trucoCanStartEnvido(match, seatNo) {
  if (match.envido_closed || match.truco_value > 1) return false;
  return match.tricks.length === 0 && !match.table.some(c => c.seat_no === seatNo);
}

function trucoLegalActions(match, seatNo) {
  if (match.finished || seatNo !== trucoCurrentSeat(match)) return [];
  if (match.envido_pending) {
    return ['QUIERO', 'NO_QUIERO', ...trucoEnvidoRaises(match)];
  }
  if (match.truco_call > 0) {
    const actions = ['QUIERO', 'NO_QUIERO'];
    if (match.truco_call < 4) actions.push(trucoCallOfValue(match.truco_call + 1));
    if (match.truco_call === 2 && trucoCanStartEnvido(match, seatNo)) {
      actions.push(...trucoEnvidoRaises(match));
    }
    return actions;
  }
  const actions = ['PLAY_CARD', 'MAZO'];
  if (trucoCanStartEnvido(match, seatNo)) {
    actions.push(...trucoEnvidoRaises(match));
  }
  const team = trucoTeamOf(seatNo);
  if (match.truco_value < 4 && (match.truco_owner === -1 || match.truco_owner === team)) {
    actions.push(trucoCallOfValue(match.truco_value + 1));
  }
  return actions;
}

function trucoEnvidoAcceptedPoints(match) {
  const calls = match.envido_calls;
  if (calls[calls.length - 1] === 'FALTA_ENVIDO') {
    const leader = Math.max(match.scores[0], match.scores[1]);
    return Math.max(1, match.points - leader);
  }
  return calls.reduce((sum, c) => sum + (c === 'REAL_ENVIDO' ? 3 : 2), 0);
}

function trucoEnvidoRejectedPoints(match) {
  const prior = match.envido_calls.slice(0, -1);
  if (prior.length === 0) return 1;
  return prior.reduce((sum, c) => sum + (c === 'REAL_ENVIDO' ? 3 : 2), 0);
}

function awardTrucoPoints(match, team, pts) {
  match.scores[team] = Math.min(match.points, match.scores[team] + pts);
  if (match.scores[team] >= match.points) {
    match.finished = true;
    match.winner_team = team;
    return true;
  }
  return false;
}

function finishTrucoHand(match, winnerTeam, pts) {
  const ended = awardTrucoPoints(match, winnerTeam, pts);
  if (!ended) {
    match.hand_no += 1;
    match.mano_seat = trucoNextSeat(match, match.mano_seat);
    dealTrucoHand(match);
  }
  return ended;
}

function decideTrucoHandFromTricks(match) {
  const t = match.tricks;
  if (t.length < 2) return null;
  const w0 = t.filter(x => x === 0).length;
  const w1 = t.filter(x => x === 1).length;
  if (w0 >= 2) return 0;
  if (w1 >= 2) return 1;
  if (t[0] === -1 && t[1] !== -1) return t[1];
  if (t[0] !== -1 && t[1] === -1) return t[0];
  if (t.length === 3) {
    if (t[2] !== -1) return t[2];
    if (t[0] !== -1) return t[0];
    return trucoTeamOf(match.mano_seat);
  }
  return null;
}

function applyTrucoAction(match, seatNo, action, card) {
  const legal = trucoLegalActions(match, seatNo);
  if (match.finished)
    return {
      ok: false,
      status: 409,
      slug: 'casino-table-state-conflict',
      detail: 'La partida ya terminó.',
    };
  if (seatNo !== trucoCurrentSeat(match)) {
    return { ok: false, status: 409, slug: 'casino-not-your-turn', detail: 'No es tu turno.' };
  }
  if (!legal.includes(action)) {
    return {
      ok: false,
      status: 409,
      slug: 'casino-table-state-conflict',
      detail: 'Esa jugada no se puede hacer ahora.',
    };
  }

  if (action === 'PLAY_CARD') {
    const hand = match.hands[seatNo] ?? [];
    if (!hand.includes(card)) {
      return {
        ok: false,
        status: 409,
        slug: 'casino-table-state-conflict',
        detail: 'No tenés esa carta.',
      };
    }
    match.hands[seatNo] = hand.filter(c => c !== card);
    const trickNo = match.tricks.length + 1;
    match.table.push({ trick: trickNo, seat_no: seatNo, card });

    const trickCards = match.table.filter(c => c.trick === trickNo);
    if (trickCards.length < match.seats) {
      match.turn = trucoNextSeat(match, seatNo);
      return { ok: true, handClosed: false };
    }

    // Close trick
    let bestStrength = -1;
    const winners = [];
    for (const tc of trickCards) {
      const str = trucoStrength(tc.card);
      if (str > bestStrength) {
        bestStrength = str;
        winners.length = 0;
        winners.push(tc);
      } else if (str === bestStrength) {
        winners.push(tc);
      }
    }
    const teams = new Set(winners.map(w => trucoTeamOf(w.seat_no)));
    const trickWinnerTeam = teams.size > 1 ? -1 : trucoTeamOf(winners[0].seat_no);
    match.tricks.push(trickWinnerTeam);

    const handWinner = decideTrucoHandFromTricks(match);
    if (handWinner !== null) {
      finishTrucoHand(match, handWinner, match.truco_value);
      return { ok: true, handClosed: true };
    }

    const nextLeader = trickWinnerTeam === -1 ? match.trick_leader : winners[0].seat_no;
    match.trick_leader = nextLeader;
    match.turn = nextLeader;
    return { ok: true, handClosed: false };
  }

  if (action === 'MAZO') {
    finishTrucoHand(match, 1 - trucoTeamOf(seatNo), match.truco_value);
    return { ok: true, handClosed: true };
  }

  if (action === 'ENVIDO' || action === 'REAL_ENVIDO' || action === 'FALTA_ENVIDO') {
    // "El envido está primero" suspends an unanswered initial TRUCO call
    if (match.truco_call === 2) {
      match.truco_call = 0;
      match.truco_caller = 0;
    }
    match.envido_calls.push(action);
    match.envido_caller = seatNo;
    match.envido_pending = true;
    return { ok: true, handClosed: false };
  }

  if (action === 'TRUCO' || action === 'RETRUCO' || action === 'VALE_CUATRO') {
    if (match.truco_call > 0) {
      match.truco_value = match.truco_call;
    }
    match.truco_call = trucoValueOfCall(action);
    match.truco_caller = seatNo;
    return { ok: true, handClosed: false };
  }

  if (action === 'QUIERO') {
    if (match.envido_pending) {
      const pts = trucoEnvidoAcceptedPoints(match);
      // Compare envido starting from mano (mano wins ties)
      let bestSeat = match.mano_seat;
      let bestPts = -1;
      for (let i = 0; i < match.seats; i++) {
        const s = ((match.mano_seat - 1 + i) % match.seats) + 1;
        const p = trucoEnvidoPoints(match.dealt[s]);
        if (p > bestPts) {
          bestPts = p;
          bestSeat = s;
        }
      }
      match.envido_pending = false;
      match.envido_closed = true;
      match.envido_points = bestPts;
      match.envido_seat = bestSeat;
      awardTrucoPoints(match, trucoTeamOf(bestSeat), pts);
      return { ok: true, handClosed: match.finished };
    }
    if (match.truco_call > 0) {
      match.truco_value = match.truco_call;
      match.truco_owner = trucoTeamOf(seatNo);
      match.truco_call = 0;
      match.truco_caller = 0;
      return { ok: true, handClosed: false };
    }
  }

  if (action === 'NO_QUIERO') {
    if (match.envido_pending) {
      const pts = trucoEnvidoRejectedPoints(match);
      const winnerTeam = trucoTeamOf(match.envido_caller);
      match.envido_pending = false;
      match.envido_closed = true;
      awardTrucoPoints(match, winnerTeam, pts);
      return { ok: true, handClosed: match.finished };
    }
    if (match.truco_call > 0) {
      const winnerTeam = trucoTeamOf(match.truco_caller);
      const pts = match.truco_value;
      match.truco_call = 0;
      match.truco_caller = 0;
      finishTrucoHand(match, winnerTeam, pts);
      return { ok: true, handClosed: true };
    }
  }

  return {
    ok: false,
    status: 409,
    slug: 'casino-table-state-conflict',
    detail: 'Acción no válida.',
  };
}

function trucoPlayerView(match, seatNo) {
  let pending_call = null;
  if (match.envido_pending) {
    pending_call = {
      type: match.envido_calls[match.envido_calls.length - 1],
      seat_no: match.envido_caller,
    };
  } else if (match.truco_call > 0) {
    pending_call = {
      type: trucoCallOfValue(match.truco_call),
      seat_no: match.truco_caller,
    };
  }
  return {
    hand_no: match.hand_no,
    score: [...match.scores],
    mano_seat: match.mano_seat,
    current_seat: match.finished ? null : trucoCurrentSeat(match),
    pending_call,
    truco_value: match.truco_value,
    table_cards: match.table.map(c => ({ ...c })),
    envido_result:
      match.envido_seat > 0 ? { points: match.envido_points, seat_no: match.envido_seat } : null,
    my_cards: seatNo ? [...(match.hands[seatNo] ?? [])] : [],
    legal_actions: seatNo ? trucoLegalActions(match, seatNo) : [],
    finished: match.finished,
    winner_team: match.finished ? match.winner_team : null,
  };
}

// --- Registration -----------------------------------------------------------

export function registerCasinoStudentMock(app, { requireSession, timings = {} } = {}) {
  const sessionSettleMs = timings.sessionSettleMs ?? 1500;
  const blackjackBotBetMs = timings.blackjackBotBetMs ?? 600;
  const blackjackBotTurnMs = timings.blackjackBotTurnMs ?? 700;
  const trucoBotJoinMs = timings.trucoBotJoinMs ?? 3000;
  const trucoBotTurnMs = timings.trucoBotTurnMs ?? 800;

  let nextSessionId = 1;
  let nextRoundId = 1;
  let nextTableId = 1;

  /** sessionId -> session record */
  const sessions = new Map();
  /** round records (newest pushed last) */
  const rounds = [];
  /** tableId -> blackjack table record */
  const bjTables = new Map();
  /** sessionId -> bj tableId */
  const sessionToBjTable = new Map();
  /** tableId -> truco table record */
  const trucoTables = new Map();
  /** sessionId -> truco tableId */
  const sessionToTrucoTable = new Map();

  const roomsForCourse = courseId => (DEFAULT_DEMO_COURSES.has(courseId) ? DEMO_ROOMS : DEMO_ROOMS);

  function sessionToWire(s) {
    return {
      session_id: s.sessionId,
      external_id: s.externalId,
      course_id: s.courseId,
      room_id: s.roomId,
      status: s.status,
      buy_in: s.buyIn,
      chips: s.chips,
      close_reason: s.closeReason,
      payout_amount: s.payoutAmount,
      last_activity_at: s.lastActivityAt,
      created_at: s.createdAt,
      closed_at: s.closedAt,
    };
  }

  function findOwnSession(req, res, user) {
    const sessionId = Number(req.params.sessionId);
    const session = Number.isInteger(sessionId) ? sessions.get(sessionId) : undefined;
    if (!session || session.userId !== user.id || session.courseId !== req.params.courseId) {
      sendProblem(res, 404, 'casino-session-not-found', 'La sesión no existe.');
      return null;
    }
    return session;
  }

  function findRoom(courseId, roomId) {
    const id = Number(roomId);
    if (!Number.isInteger(id)) return undefined;
    return roomsForCourse(courseId).find(r => r.room_id === id);
  }

  // --- SSE helpers ----------------------------------------------------------

  function writeSseEvent(res, payload) {
    try {
      res.write(`event: table\ndata: ${JSON.stringify(payload)}\n\n`);
    } catch {
      // client disconnected
    }
  }

  function setupSse(req, res, subscribers, onInitPayload) {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders?.();
    const sub = { res };
    subscribers.add(sub);
    writeSseEvent(res, onInitPayload());
    const heartbeat = setInterval(() => {
      try {
        res.write(':heartbeat\n\n');
      } catch {
        clearInterval(heartbeat);
        subscribers.delete(sub);
      }
    }, 15_000);
    heartbeat.unref?.();
    req.on('close', () => {
      clearInterval(heartbeat);
      subscribers.delete(sub);
    });
    return sub;
  }

  // --- Blackjack table management -------------------------------------------

  function bjTableToWire(table) {
    let publicRound = null;
    if (table.round) {
      const r = table.round;
      const shownDealer =
        r.phase === 'SETTLED' || r.dealer_cards.length === 0
          ? [...r.dealer_cards]
          : [r.dealer_cards[0]];
      publicRound = {
        phase: r.phase,
        current_seat: blackjackTurnSeat(r)?.seat_no ?? null,
        dealer_cards: shownDealer,
        seats: r.seats.map(s => ({
          seat_no: s.seat_no,
          student_id: s.student_id,
          bet: s.bet,
          insurance: s.insurance,
          abandoned: s.abandoned,
          voided: s.voided,
          hands: s.hands.map(h => ({
            cards: [...h.cards],
            bet: h.bet,
            from_split: h.from_split,
            doubled: h.doubled,
            done: h.done,
          })),
        })),
      };
    }
    return {
      table_id: table.tableId,
      room_id: table.roomId,
      phase: table.phase,
      phase_deadline: table.phaseDeadline,
      version: table.version,
      seats: table.seats.map(s => ({
        seat_no: s.seatNo,
        student_id: s.studentId,
        leaving: s.leaving,
      })),
      round: publicRound,
      legal_actions: table.round ? blackjackLegalActions(table.round, table.config) : [],
      last_round: table.lastRound,
    };
  }

  function broadcastBjTable(table) {
    const wire = bjTableToWire(table);
    for (const sub of [...table.subscribers]) {
      writeSseEvent(sub.res, wire);
      if (wire.seats.length === 0) {
        try {
          sub.res.end();
        } catch {
          // ignore
        }
        table.subscribers.delete(sub);
      }
    }
  }

  function clearBjTimers(table) {
    if (table.bettingTimer) {
      clearTimeout(table.bettingTimer);
      table.bettingTimer = null;
    }
    if (table.botBetTimer) {
      clearTimeout(table.botBetTimer);
      table.botBetTimer = null;
    }
    if (table.botTurnTimer) {
      clearTimeout(table.botTurnTimer);
      table.botTurnTimer = null;
    }
  }

  function dealBjRound(table) {
    clearBjTimers(table);
    const r = table.round;
    if (!r || r.seats.length === 0) {
      table.phase = 'WAITING';
      table.phaseDeadline = null;
      table.round = null;
      table.version += 1;
      broadcastBjTable(table);
      return;
    }

    r.shoe = createFrenchShoe(table.config.decks);
    r.dealer_cards = [];
    for (const seat of r.seats) {
      seat.hands = [{ cards: [], bet: seat.bet, from_split: false, doubled: false, done: false }];
    }
    for (let pass = 0; pass < 2; pass++) {
      for (const seat of r.seats) {
        const hand = seat.hands[0];
        hand.cards.push(r.shoe.pop());
        if (handEval(hand.cards).total >= 21) hand.done = true;
      }
      r.dealer_cards.push(r.shoe.pop());
    }
    for (const seat of r.seats) {
      if (seat.abandoned) {
        for (const h of seat.hands) h.done = true;
      }
    }
    r.phase = 'PLAYING';
    table.phase = 'PLAYING';
    table.lastRound = null;
    table.phaseDeadline = isoAfterMs((table.turnTimeoutSeconds ?? 30) * 1000);
    table.version += 1;

    if (!blackjackTurnSeat(r)) {
      settleBjRound(table);
      return;
    }
    broadcastBjTable(table);
    scheduleBjBotIfTurn(table);
  }

  function settleBjRound(table) {
    clearBjTimers(table);
    const r = table.round;
    if (!r) return;

    const anyLiveNonNatural = r.seats
      .filter(s => !s.voided)
      .flatMap(s => s.hands)
      .some(h => !handEval(h.cards).bust && !isHandNatural(h));

    if (anyLiveNonNatural) {
      while (r.shoe.length > 0) {
        const dEval = handEval(r.dealer_cards);
        const shouldHit =
          dEval.total < 17 ||
          (dEval.total === 17 && dEval.soft && table.config.dealer_hits_soft_17);
        if (!shouldHit) break;
        r.dealer_cards.push(r.shoe.pop());
      }
    }

    const dealerEval = handEval(r.dealer_cards);
    const dealerBlackjack = r.dealer_cards.length === 2 && dealerEval.total === 21;

    const settledSeats = [];
    let bankDelta = 0;

    for (const seat of r.seats) {
      const settledHands = [];
      let handsReturn = 0;
      for (let i = 0; i < seat.hands.length; i++) {
        const h = seat.hands[i];
        if (seat.voided) {
          settledHands.push({ cards: [...h.cards], bet: h.bet, outcome: null, return: 0 });
        } else {
          const outcome = settleBlackjackHand(
            h,
            dealerEval.total,
            dealerEval.bust,
            dealerBlackjack,
            table.config,
            i,
          );
          handsReturn += outcome.returned;
          settledHands.push({
            cards: [...h.cards],
            bet: h.bet,
            outcome: outcome.outcome,
            return: outcome.returned,
          });
        }
      }

      const insurance = seat.voided ? 0 : seat.insurance;
      const insuranceReturn = seat.voided || !dealerBlackjack ? 0 : insurance * 3;
      const totalStake = seat.voided ? 0 : seat.staked;
      const totalReturn = seat.voided ? 0 : handsReturn + insuranceReturn;
      const net = totalReturn - totalStake;
      bankDelta += totalStake - totalReturn;

      settledSeats.push({
        seat_no: seat.seat_no,
        student_id: seat.student_id,
        abandoned: seat.abandoned,
        voided: seat.voided,
        insurance,
        insurance_return: insuranceReturn,
        total_stake: totalStake,
        total_return: totalReturn,
        net,
        hands: settledHands,
      });

      if (seat.session_id) {
        const sess = sessions.get(seat.session_id);
        if (sess && !seat.voided) {
          sess.chips += totalReturn;
          sess.lastActivityAt = new Date().toISOString();
          if (sess.chips <= 0) {
            sess.chips = 0;
            sess.status = 'CLOSED';
            sess.closeReason = 'BUSTED';
            sess.payoutAmount = 0;
            sess.closedAt = new Date().toISOString();
            const tblSeat = table.seats.find(ts => ts.sessionId === sess.sessionId);
            if (tblSeat) tblSeat.leaving = true;
          }
        }
      }
    }

    const roundId = nextRoundId++;
    const now = new Date().toISOString();
    table.lastRound = {
      round_id: roundId,
      settled_at: now,
      dealer_cards: [...r.dealer_cards],
      dealer_total: dealerEval.total,
      seats: settledSeats,
    };

    for (const s of settledSeats) {
      if (!s.student_id.startsWith('bot-')) {
        rounds.push({
          userId: s.student_id,
          courseId: table.courseId,
          wire: {
            round_id: roundId,
            room_id: table.roomId,
            game: 'BLACKJACK',
            outcome: table.lastRound,
            bank_delta: bankDelta,
            created_at: now,
          },
        });
      }
    }

    // Release seats marked leaving
    for (const seat of [...table.seats]) {
      if (seat.leaving) {
        table.seats = table.seats.filter(ts => ts.seatNo !== seat.seatNo);
        if (seat.sessionId) sessionToBjTable.delete(seat.sessionId);
      }
    }
    // If no human seats remain, remove bots and close table
    if (!table.seats.some(ts => !ts.isBot)) {
      table.seats = [];
    }

    table.phase = 'WAITING';
    table.phaseDeadline = null;
    table.round = null;
    table.version += 1;
    broadcastBjTable(table);
  }

  function scheduleBjBotIfTurn(table) {
    if (table.botTurnTimer) {
      clearTimeout(table.botTurnTimer);
      table.botTurnTimer = null;
    }
    if (!table.round || table.phase !== 'PLAYING') return;
    const turn = blackjackTurnSeat(table.round);
    if (!turn) {
      settleBjRound(table);
      return;
    }
    const tableSeat = table.seats.find(s => s.seatNo === turn.seat_no);
    if (!tableSeat?.isBot) return;

    table.botTurnTimer = setTimeout(() => {
      table.botTurnTimer = null;
      if (!table.round || table.phase !== 'PLAYING') return;
      const current = blackjackTurnSeat(table.round);
      if (!current || current.seat_no !== turn.seat_no) return;
      const handIdx = blackjackCurrentHandIndex(current);
      const hand = current.hands[handIdx];
      const ev = handEval(hand.cards);
      if (ev.total < 17 && table.round.shoe.length > 0) {
        hand.cards.push(table.round.shoe.pop());
        if (handEval(hand.cards).total >= 21) hand.done = true;
      } else {
        hand.done = true;
      }
      current.acted = true;
      table.version += 1;
      if (!blackjackTurnSeat(table.round)) {
        settleBjRound(table);
      } else {
        table.phaseDeadline = isoAfterMs((table.turnTimeoutSeconds ?? 30) * 1000);
        broadcastBjTable(table);
        scheduleBjBotIfTurn(table);
      }
    }, blackjackBotTurnMs);
    table.botTurnTimer.unref?.();
  }

  // --- Truco table management -----------------------------------------------

  function trucoTableToWire(table, viewerSeatNo) {
    return {
      table_id: table.tableId,
      room_id: table.roomId,
      phase: table.phase,
      phase_deadline: table.phaseDeadline,
      version: table.version,
      invite_code: table.inviteCode,
      seats: table.seats.map(s => ({
        seat_no: s.seatNo,
        team: s.team,
        student_id: s.studentId,
      })),
      my_seat: viewerSeatNo,
      match: table.match ? trucoPlayerView(table.match, viewerSeatNo) : null,
    };
  }

  function broadcastTrucoTable(table) {
    for (const sub of [...table.subscribers]) {
      const wire = trucoTableToWire(table, sub.seatNo);
      writeSseEvent(sub.res, wire);
      if (wire.seats.length === 0 || wire.match?.finished) {
        try {
          sub.res.end();
        } catch {
          // ignore
        }
        table.subscribers.delete(sub);
      }
    }
  }

  function clearTrucoTimers(table) {
    if (table.botJoinTimer) {
      clearTimeout(table.botJoinTimer);
      table.botJoinTimer = null;
    }
    if (table.botTurnTimer) {
      clearTimeout(table.botTurnTimer);
      table.botTurnTimer = null;
    }
  }

  function settleTrucoMatch(table) {
    clearTrucoTimers(table);
    const match = table.match;
    if (!match || !match.finished) return;
    const now = new Date().toISOString();
    const stake = table.config.stake;
    const commissionPct = table.config.commission_percent ?? 0;
    const commission = Math.ceil((stake * commissionPct) / 100);
    const winnerGain = Math.max(0, stake - commission);

    const roundId = nextRoundId++;
    for (const seat of table.seats) {
      if (!seat.sessionId) continue;
      const sess = sessions.get(seat.sessionId);
      if (!sess) continue;
      const won = seat.team === match.winner_team;
      if (won) {
        sess.chips = stake + winnerGain;
        sess.status = 'PAYOUT_PENDING';
        sess.closeReason = 'CASH_OUT';
        sess.payoutAmount = sess.chips;
        sess.lastActivityAt = now;
        const t = setTimeout(() => {
          if (sess.status === 'PAYOUT_PENDING') {
            sess.status = 'CLOSED';
            sess.closedAt = new Date().toISOString();
          }
        }, sessionSettleMs);
        t.unref?.();
      } else {
        sess.chips = 0;
        sess.status = 'CLOSED';
        sess.closeReason = 'BUSTED';
        sess.payoutAmount = 0;
        sess.lastActivityAt = now;
        sess.closedAt = now;
      }

      rounds.push({
        userId: sess.userId,
        courseId: table.courseId,
        wire: {
          round_id: roundId,
          room_id: table.roomId,
          game: 'TRUCO',
          outcome: {
            result: 'MATCH_WON',
            hand_no: match.hand_no,
            score_after: [...match.scores],
            winner_team: match.winner_team,
            match_finished: true,
          },
          bank_delta: commission,
          created_at: now,
        },
      });
    }

    table.seats = [];
    table.phaseDeadline = null;
  }

  function chooseTrucoBotMove(match, botSeatNo) {
    const legal = trucoLegalActions(match, botSeatNo);
    const hand = match.hands[botSeatNo] ?? [];
    const dealt = match.dealt[botSeatNo] ?? hand;

    if (match.envido_pending) {
      const env = trucoEnvidoPoints(dealt);
      if (env >= 24 && legal.includes('QUIERO')) return { action: 'QUIERO' };
      if (env >= 20 && randomInt(2) === 0 && legal.includes('QUIERO')) return { action: 'QUIERO' };
      return { action: 'NO_QUIERO' };
    }

    if (match.truco_call > 0) {
      const maxStr = hand.reduce((m, c) => Math.max(m, trucoStrength(c)), 0);
      if (maxStr >= 8 && legal.includes('QUIERO')) return { action: 'QUIERO' };
      if (randomInt(10) < 6 && legal.includes('QUIERO')) return { action: 'QUIERO' };
      return { action: 'NO_QUIERO' };
    }

    // Occasionally call Envido on trick 1 if holding a good pair
    if (legal.includes('ENVIDO') && trucoEnvidoPoints(dealt) >= 27 && randomInt(10) < 6) {
      return { action: 'ENVIDO' };
    }
    // Occasionally call Truco with a strong card
    const maxStr = hand.reduce((m, c) => Math.max(m, trucoStrength(c)), 0);
    if (legal.includes('TRUCO') && maxStr >= 10 && randomInt(10) < 3) {
      return { action: 'TRUCO' };
    }

    // Play a card: try to beat opponent's card on current trick, else play lowest
    const trickNo = match.tricks.length + 1;
    const oppPlayed = match.table.find(c => c.trick === trickNo && c.seat_no !== botSeatNo);
    const sorted = [...hand].sort((a, b) => trucoStrength(a) - trucoStrength(b));
    if (oppPlayed) {
      const oppStr = trucoStrength(oppPlayed.card);
      const winner = sorted.find(c => trucoStrength(c) > oppStr);
      if (winner) return { action: 'PLAY_CARD', card: winner };
    }
    return { action: 'PLAY_CARD', card: sorted[0] };
  }

  function scheduleTrucoBotIfTurn(table) {
    if (table.botTurnTimer) {
      clearTimeout(table.botTurnTimer);
      table.botTurnTimer = null;
    }
    if (!table.match || table.match.finished || table.phase !== 'PLAYING') return;
    const currentSeat = trucoCurrentSeat(table.match);
    const seat = table.seats.find(s => s.seatNo === currentSeat);
    if (!seat?.isBot) return;

    table.botTurnTimer = setTimeout(() => {
      table.botTurnTimer = null;
      if (!table.match || table.match.finished || table.phase !== 'PLAYING') return;
      const nowSeat = trucoCurrentSeat(table.match);
      if (nowSeat !== seat.seatNo) return;
      const move = chooseTrucoBotMove(table.match, seat.seatNo);
      const applied = applyTrucoAction(table.match, seat.seatNo, move.action, move.card);
      if (!applied.ok) return;
      table.version += 1;
      if (table.match.finished) {
        settleTrucoMatch(table);
        broadcastTrucoTable(table);
      } else {
        table.phaseDeadline = isoAfterMs((table.turnTimeoutSeconds ?? 30) * 1000);
        broadcastTrucoTable(table);
        scheduleTrucoBotIfTurn(table);
      }
    }, trucoBotTurnMs);
    table.botTurnTimer.unref?.();
  }

  // --- Routes: Rooms & History ----------------------------------------------

  app.get('/api/market/courses/:courseId/casino/rooms', (req, res) => {
    const user = requireSession(req, res);
    if (!user) return;
    const list = roomsForCourse(req.params.courseId);
    res.status(200).json(springPagedModel(list, req.query.page, req.query.size, 12));
  });

  app.get('/api/market/courses/:courseId/casino/rooms/:roomId', (req, res) => {
    const user = requireSession(req, res);
    if (!user) return;
    const room = findRoom(req.params.courseId, req.params.roomId);
    if (!room) {
      sendProblem(res, 404, 'casino-room-not-found', 'La sala no existe en este curso.');
      return;
    }
    res.status(200).json(room);
  });

  app.get('/api/market/courses/:courseId/casino/me/rounds', (req, res) => {
    const user = requireSession(req, res);
    if (!user) return;
    const own = rounds
      .filter(r => r.userId === user.id && r.courseId === req.params.courseId)
      .map(r => r.wire)
      .reverse();
    res.status(200).json(springPagedModel(own, req.query.page, req.query.size, 20));
  });

  // --- Routes: Sessions -----------------------------------------------------

  app.post('/api/market/courses/:courseId/casino/rooms/:roomId/sessions', (req, res) => {
    const user = requireSession(req, res);
    if (!user) return;
    const room = findRoom(req.params.courseId, req.params.roomId);
    if (!room) {
      sendProblem(res, 404, 'casino-room-not-found', 'La sala no existe en este curso.');
      return;
    }
    const buyIn = req.body?.buy_in;
    const minBuyIn = room.game === 'TRUCO' ? room.config.stake : room.config.min_buy_in;
    const maxBuyIn = room.game === 'TRUCO' ? room.config.stake : room.config.max_buy_in;
    if (!Number.isInteger(buyIn) || buyIn < minBuyIn || buyIn > maxBuyIn) {
      sendProblem(
        res,
        422,
        'casino-bet-out-of-limits',
        `La entrada debe estar entre ${minBuyIn} y ${maxBuyIn} monedas.`,
      );
      return;
    }

    const now = new Date().toISOString();
    const record = {
      sessionId: nextSessionId++,
      externalId: randomUUID(),
      userId: user.id,
      courseId: req.params.courseId,
      roomId: room.room_id,
      game: room.game,
      status: 'PENDING_HOLD',
      buyIn,
      chips: 0,
      closeReason: null,
      payoutAmount: null,
      lastActivityAt: now,
      createdAt: now,
      closedAt: null,
    };
    sessions.set(record.sessionId, record);

    const timer = setTimeout(() => {
      if (record.status === 'PENDING_HOLD') {
        record.status = 'ACTIVE';
        record.chips = record.buyIn;
        record.lastActivityAt = new Date().toISOString();
      }
    }, sessionSettleMs);
    timer.unref?.();

    res.status(202).json(sessionToWire(record));
  });

  app.get('/api/market/courses/:courseId/casino/sessions', (req, res) => {
    const user = requireSession(req, res);
    if (!user) return;
    const list = [...sessions.values()]
      .filter(s => s.userId === user.id && s.courseId === req.params.courseId)
      .sort((a, b) => b.sessionId - a.sessionId)
      .map(sessionToWire);
    res.status(200).json(springPagedModel(list, req.query.page, req.query.size, 20));
  });

  app.get('/api/market/courses/:courseId/casino/sessions/:sessionId', (req, res) => {
    const user = requireSession(req, res);
    if (!user) return;
    const session = findOwnSession(req, res, user);
    if (!session) return;
    res.status(200).json(sessionToWire(session));
  });

  app.post('/api/market/courses/:courseId/casino/sessions/:sessionId/cash-out', (req, res) => {
    const user = requireSession(req, res);
    if (!user) return;
    const session = findOwnSession(req, res, user);
    if (!session) return;

    if (session.status !== 'ACTIVE') {
      sendProblem(res, 409, 'casino-session-not-active', 'La sesión no está activa.');
      return;
    }

    // Check if seated with a live hand/match
    const bjId = sessionToBjTable.get(session.sessionId);
    if (bjId !== undefined) {
      const table = bjTables.get(bjId);
      const seat = table?.seats.find(s => s.sessionId === session.sessionId);
      const hasLiveHand =
        table?.phase === 'PLAYING' &&
        table.round?.seats.some(rs => rs.seat_no === seat?.seatNo && !rs.voided);
      if (hasLiveHand) {
        sendProblem(
          res,
          409,
          'casino-table-state-conflict',
          'No podés retirarte con una mano en juego.',
        );
        return;
      }
      if (table && seat) {
        table.seats = table.seats.filter(s => s.sessionId !== session.sessionId);
        sessionToBjTable.delete(session.sessionId);
        if (!table.seats.some(s => !s.isBot)) {
          clearBjTimers(table);
          table.seats = [];
        }
        table.version += 1;
        broadcastBjTable(table);
      }
    }

    const trucoId = sessionToTrucoTable.get(session.sessionId);
    if (trucoId !== undefined) {
      const table = trucoTables.get(trucoId);
      if (table && table.phase === 'PLAYING' && !table.match?.finished) {
        sendProblem(
          res,
          409,
          'casino-table-state-conflict',
          'No podés retirarte durante una partida de truco; tenés que abandonarla.',
        );
        return;
      }
      if (table) {
        clearTrucoTimers(table);
        table.seats = table.seats.filter(s => s.sessionId !== session.sessionId);
        sessionToTrucoTable.delete(session.sessionId);
        table.version += 1;
        broadcastTrucoTable(table);
      }
    }

    const now = new Date().toISOString();
    session.closeReason = 'CASH_OUT';
    session.lastActivityAt = now;
    if (session.chips <= 0) {
      session.status = 'CLOSED';
      session.payoutAmount = 0;
      session.closedAt = now;
      res.status(200).json(sessionToWire(session));
      return;
    }

    session.status = 'PAYOUT_PENDING';
    session.payoutAmount = session.chips;
    const timer = setTimeout(() => {
      if (session.status === 'PAYOUT_PENDING') {
        session.status = 'CLOSED';
        session.closedAt = new Date().toISOString();
      }
    }, sessionSettleMs);
    timer.unref?.();

    res.status(200).json(sessionToWire(session));
  });

  // --- Routes: Roulette -----------------------------------------------------

  app.post(
    '/api/market/courses/:courseId/casino/sessions/:sessionId/roulette/spins',
    (req, res) => {
      const user = requireSession(req, res);
      if (!user) return;
      const session = findOwnSession(req, res, user);
      if (!session) return;
      if (session.game !== 'ROULETTE') {
        sendProblem(res, 422, 'casino-game-not-available', 'Esta sesión no es de ruleta.');
        return;
      }
      if (session.status !== 'ACTIVE') {
        sendProblem(res, 409, 'casino-session-not-active', 'La sesión no está activa.');
        return;
      }

      const room = findRoom(session.courseId, session.roomId);
      const check = validateRouletteBets(req.body?.bets, room.config, session.chips);
      if (!check.ok) {
        sendProblem(res, 422, 'casino-bet-out-of-limits', check.detail);
        return;
      }

      const drawn = randomInt(37);
      const color = rouletteColorOf(drawn);
      let totalReturned = 0;
      const betResults = check.bets.map(bet => {
        const won = rouletteBetWins(bet, drawn);
        const payout = room.config.payout_by_type[bet.type];
        const returned = won ? bet.amount * (1 + payout) : 0;
        totalReturned += returned;
        return {
          type: bet.type,
          selection: bet.selection,
          amount: bet.amount,
          won,
          returned,
        };
      });

      session.chips = session.chips - check.total + totalReturned;
      const now = new Date().toISOString();
      session.lastActivityAt = now;
      if (session.chips <= 0) {
        session.chips = 0;
        session.status = 'CLOSED';
        session.closeReason = 'BUSTED';
        session.payoutAmount = 0;
        session.closedAt = now;
      }

      const roundId = nextRoundId++;
      rounds.push({
        userId: user.id,
        courseId: session.courseId,
        wire: {
          round_id: roundId,
          room_id: session.roomId,
          game: 'ROULETTE',
          outcome: { number: drawn, color, staked: check.total, returned: totalReturned },
          bank_delta: check.total - totalReturned,
          created_at: now,
        },
      });

      res.status(200).json({
        round_id: roundId,
        number: drawn,
        color,
        bets: betResults,
        chips: session.chips,
        session_status: session.status,
      });
    },
  );

  // --- Routes: Blackjack ----------------------------------------------------

  app.post(
    '/api/market/courses/:courseId/casino/sessions/:sessionId/blackjack/seat',
    (req, res) => {
      const user = requireSession(req, res);
      if (!user) return;
      const session = findOwnSession(req, res, user);
      if (!session) return;
      if (session.game !== 'BLACKJACK') {
        sendProblem(res, 422, 'casino-game-not-available', 'Esta sesión no es de blackjack.');
        return;
      }
      if (session.status !== 'ACTIVE') {
        sendProblem(res, 409, 'casino-session-not-active', 'La sesión no está activa.');
        return;
      }

      const existingTableId = sessionToBjTable.get(session.sessionId);
      if (existingTableId !== undefined) {
        const existing = bjTables.get(existingTableId);
        if (existing && existing.seats.some(s => s.sessionId === session.sessionId)) {
          res.status(200).json(bjTableToWire(existing));
          return;
        }
        sessionToBjTable.delete(session.sessionId);
      }

      const room = findRoom(session.courseId, session.roomId);
      const tableId = nextTableId++;
      const table = {
        tableId,
        courseId: session.courseId,
        roomId: room.room_id,
        config: room.config,
        turnTimeoutSeconds: room.turn_timeout_seconds ?? 30,
        phase: 'WAITING',
        phaseDeadline: null,
        version: 1,
        seats: [
          {
            seatNo: 1,
            studentId: user.id,
            sessionId: session.sessionId,
            leaving: false,
            isBot: false,
          },
          { seatNo: 2, studentId: 'bot-blackjack-1', sessionId: null, leaving: false, isBot: true },
        ],
        round: null,
        lastRound: null,
        subscribers: new Set(),
        bettingTimer: null,
        botBetTimer: null,
        botTurnTimer: null,
      };
      bjTables.set(tableId, table);
      sessionToBjTable.set(session.sessionId, tableId);
      res.status(200).json(bjTableToWire(table));
    },
  );

  app.delete(
    '/api/market/courses/:courseId/casino/sessions/:sessionId/blackjack/seat',
    (req, res) => {
      const user = requireSession(req, res);
      if (!user) return;
      const session = findOwnSession(req, res, user);
      if (!session) return;

      const tableId = sessionToBjTable.get(session.sessionId);
      const table = tableId !== undefined ? bjTables.get(tableId) : undefined;
      const seat = table?.seats.find(s => s.sessionId === session.sessionId);
      if (!table || !seat) {
        sendProblem(res, 404, 'casino-table-not-found', 'La sesión no está sentada en una mesa.');
        return;
      }

      const roundSeat = table.round?.seats.find(rs => rs.seat_no === seat.seatNo && !rs.voided);
      if (roundSeat && table.phase === 'PLAYING') {
        seat.leaving = true;
        roundSeat.abandoned = true;
        for (const h of roundSeat.hands) h.done = true;
        table.version += 1;
        if (!blackjackTurnSeat(table.round)) {
          settleBjRound(table);
        } else {
          broadcastBjTable(table);
          scheduleBjBotIfTurn(table);
        }
        res.status(200).json(bjTableToWire(table));
        return;
      }

      table.seats = table.seats.filter(s => s.sessionId !== session.sessionId);
      sessionToBjTable.delete(session.sessionId);
      if (!table.seats.some(s => !s.isBot)) {
        clearBjTimers(table);
        table.seats = [];
        table.phase = 'WAITING';
        table.phaseDeadline = null;
        table.round = null;
      }
      table.version += 1;
      broadcastBjTable(table);
      res.status(200).json(bjTableToWire(table));
    },
  );

  app.get('/api/market/courses/:courseId/casino/tables/:tableId', (req, res) => {
    const user = requireSession(req, res);
    if (!user) return;
    const tableId = Number(req.params.tableId);
    const table = Number.isInteger(tableId) ? bjTables.get(tableId) : undefined;
    if (!table || table.courseId !== req.params.courseId) {
      sendProblem(res, 404, 'casino-table-not-found', 'La mesa no existe en este curso.');
      return;
    }
    res.status(200).json(bjTableToWire(table));
  });

  app.get('/api/market/courses/:courseId/casino/tables/:tableId/stream', (req, res) => {
    const user = requireSession(req, res);
    if (!user) return;
    const tableId = Number(req.params.tableId);
    const table = Number.isInteger(tableId) ? bjTables.get(tableId) : undefined;
    if (!table || table.courseId !== req.params.courseId) {
      sendProblem(res, 404, 'casino-table-not-found', 'La mesa no existe en este curso.');
      return;
    }
    setupSse(req, res, table.subscribers, () => bjTableToWire(table));
  });

  app.post(
    '/api/market/courses/:courseId/casino/sessions/:sessionId/blackjack/bets',
    (req, res) => {
      const user = requireSession(req, res);
      if (!user) return;
      const session = findOwnSession(req, res, user);
      if (!session) return;
      if (session.status !== 'ACTIVE') {
        sendProblem(res, 409, 'casino-session-not-active', 'La sesión no está activa.');
        return;
      }

      const tableId = sessionToBjTable.get(session.sessionId);
      const table = tableId !== undefined ? bjTables.get(tableId) : undefined;
      const seat = table?.seats.find(s => s.sessionId === session.sessionId);
      if (!table || !seat) {
        sendProblem(res, 404, 'casino-table-not-found', 'La sesión no está sentada.');
        return;
      }
      if (table.phase !== 'WAITING' && table.phase !== 'BETTING') {
        sendProblem(res, 409, 'casino-table-state-conflict', 'Las apuestas están cerradas.');
        return;
      }

      const amount = req.body?.amount;
      if (
        !Number.isInteger(amount) ||
        amount < table.config.min_bet ||
        amount > table.config.max_bet ||
        amount > session.chips
      ) {
        sendProblem(res, 422, 'casino-bet-out-of-limits', 'La apuesta está fuera de los límites.');
        return;
      }

      if (!table.round) {
        table.round = { phase: 'BETTING', seats: [], dealer_cards: [], shoe: [] };
        table.phase = 'BETTING';
        table.phaseDeadline = isoAfterMs((table.config.betting_window_seconds ?? 6) * 1000);
        table.bettingTimer = setTimeout(
          () => {
            table.bettingTimer = null;
            if (table.phase === 'BETTING') dealBjRound(table);
          },
          (table.config.betting_window_seconds ?? 6) * 1000,
        );
        table.bettingTimer.unref?.();
      }

      if (table.round.seats.some(rs => rs.seat_no === seat.seatNo)) {
        sendProblem(res, 409, 'casino-table-state-conflict', 'Ya apostaste en esta ronda.');
        return;
      }

      session.chips -= amount;
      session.lastActivityAt = new Date().toISOString();
      table.round.seats.push({
        seat_no: seat.seatNo,
        session_id: session.sessionId,
        student_id: user.id,
        bet: amount,
        staked: amount,
        insurance: 0,
        acted: false,
        abandoned: false,
        voided: false,
        hands: [],
      });
      table.round.seats.sort((a, b) => a.seat_no - b.seat_no);
      table.version += 1;

      // Schedule the bot seat to place its bet shortly after, then deal immediately once all bet
      const botSeats = table.seats.filter(
        s => s.isBot && !table.round.seats.some(rs => rs.seat_no === s.seatNo),
      );
      if (botSeats.length === 0 && table.round.seats.length >= table.seats.length) {
        dealBjRound(table);
      } else {
        broadcastBjTable(table);
        if (botSeats.length > 0 && !table.botBetTimer) {
          table.botBetTimer = setTimeout(() => {
            table.botBetTimer = null;
            if (table.phase !== 'BETTING' || !table.round) return;
            for (const bot of botSeats) {
              if (!table.round.seats.some(rs => rs.seat_no === bot.seatNo)) {
                const botBet = Math.min(table.config.max_bet, Math.max(table.config.min_bet, 5));
                table.round.seats.push({
                  seat_no: bot.seatNo,
                  session_id: null,
                  student_id: bot.studentId,
                  bet: botBet,
                  staked: botBet,
                  insurance: 0,
                  acted: false,
                  abandoned: false,
                  voided: false,
                  hands: [],
                });
              }
            }
            table.round.seats.sort((a, b) => a.seat_no - b.seat_no);
            if (table.round.seats.length >= table.seats.length) {
              dealBjRound(table);
            } else {
              table.version += 1;
              broadcastBjTable(table);
            }
          }, blackjackBotBetMs);
          table.botBetTimer.unref?.();
        }
      }

      res.status(200).json(bjTableToWire(table));
    },
  );

  app.post(
    '/api/market/courses/:courseId/casino/sessions/:sessionId/blackjack/actions',
    (req, res) => {
      const user = requireSession(req, res);
      if (!user) return;
      const session = findOwnSession(req, res, user);
      if (!session) return;

      const tableId = sessionToBjTable.get(session.sessionId);
      const table = tableId !== undefined ? bjTables.get(tableId) : undefined;
      const seat = table?.seats.find(s => s.sessionId === session.sessionId);
      if (!table || !seat) {
        sendProblem(res, 404, 'casino-table-not-found', 'La sesión no está sentada.');
        return;
      }

      const { action, version } = req.body ?? {};
      if (!Number.isInteger(version) || version !== table.version) {
        sendProblem(res, 409, 'casino-version-conflict', 'La mesa cambió; actualizando.');
        return;
      }
      if (table.phase !== 'PLAYING' || !table.round) {
        sendProblem(res, 409, 'casino-table-state-conflict', 'No hay una mano en juego.');
        return;
      }

      const turn = blackjackTurnSeat(table.round);
      if (!turn || turn.seat_no !== seat.seatNo) {
        sendProblem(res, 409, 'casino-not-your-turn', 'No es tu turno.');
        return;
      }
      const legal = blackjackLegalActions(table.round, table.config);
      if (!legal.includes(action)) {
        sendProblem(res, 409, 'casino-table-state-conflict', 'Acción no permitida ahora.');
        return;
      }

      const handIdx = blackjackCurrentHandIndex(turn);
      const hand = turn.hands[handIdx];
      const cost =
        action === 'DOUBLE'
          ? hand.bet
          : action === 'SPLIT'
            ? turn.bet
            : action === 'INSURANCE'
              ? Math.floor(turn.bet / 2)
              : 0;

      if (cost > session.chips) {
        sendProblem(res, 422, 'casino-bet-out-of-limits', 'No tenés fichas suficientes.');
        return;
      }

      session.chips -= cost;
      session.lastActivityAt = new Date().toISOString();
      turn.staked += cost;

      if (action === 'HIT') {
        hand.cards.push(table.round.shoe.pop());
        if (handEval(hand.cards).total >= 21) hand.done = true;
      } else if (action === 'STAND') {
        hand.done = true;
      } else if (action === 'DOUBLE') {
        hand.bet *= 2;
        hand.doubled = true;
        hand.cards.push(table.round.shoe.pop());
        hand.done = true;
      } else if (action === 'SPLIT') {
        const aces = hand.cards[0][0] === 'A';
        const [c1, c2] = hand.cards;
        const h1 = {
          cards: [c1, table.round.shoe.pop()],
          bet: turn.bet,
          from_split: true,
          doubled: false,
          done: aces,
        };
        const h2 = {
          cards: [c2, table.round.shoe.pop()],
          bet: turn.bet,
          from_split: true,
          doubled: false,
          done: aces,
        };
        if (handEval(h1.cards).total >= 21) h1.done = true;
        if (handEval(h2.cards).total >= 21) h2.done = true;
        turn.hands = [h1, h2];
      } else if (action === 'INSURANCE') {
        turn.insurance = cost;
      }
      turn.acted = true;
      table.version += 1;

      if (!blackjackTurnSeat(table.round)) {
        settleBjRound(table);
      } else {
        table.phaseDeadline = isoAfterMs((table.turnTimeoutSeconds ?? 30) * 1000);
        broadcastBjTable(table);
        scheduleBjBotIfTurn(table);
      }

      res.status(200).json(bjTableToWire(table));
    },
  );

  // --- Routes: Truco 1vs1 ---------------------------------------------------

  app.post('/api/market/courses/:courseId/casino/sessions/:sessionId/truco/seat', (req, res) => {
    const user = requireSession(req, res);
    if (!user) return;
    const session = findOwnSession(req, res, user);
    if (!session) return;
    if (session.game !== 'TRUCO') {
      sendProblem(res, 422, 'casino-game-not-available', 'Esta sesión no es de truco.');
      return;
    }
    if (session.status !== 'ACTIVE') {
      sendProblem(res, 409, 'casino-session-not-active', 'La sesión no está activa.');
      return;
    }

    const existingId = sessionToTrucoTable.get(session.sessionId);
    if (existingId !== undefined) {
      const existing = trucoTables.get(existingId);
      const seat = existing?.seats.find(s => s.sessionId === session.sessionId);
      if (existing && seat) {
        res.status(200).json(trucoTableToWire(existing, seat.seatNo));
        return;
      }
      sessionToTrucoTable.delete(session.sessionId);
    }

    const room = findRoom(session.courseId, session.roomId);
    const requestedCode =
      typeof req.body?.invite_code === 'string' && req.body.invite_code.trim()
        ? req.body.invite_code.trim().toUpperCase()
        : null;
    const requestedTeam = req.body?.team === 0 || req.body?.team === 1 ? req.body.team : null;

    if (requestedCode) {
      const found = [...trucoTables.values()].find(
        t =>
          t.courseId === session.courseId &&
          t.roomId === room.room_id &&
          t.inviteCode === requestedCode,
      );
      if (!found) {
        sendProblem(res, 404, 'casino-table-not-found', 'No existe una mesa con ese código.');
        return;
      }
      if (found.phase !== 'WAITING' || found.seats.length >= 2) {
        sendProblem(
          res,
          409,
          'casino-table-state-conflict',
          'Esa mesa ya arrancó o está completa.',
        );
        return;
      }
      const takenSeatNo = found.seats[0]?.seatNo ?? 1;
      const mySeatNo = takenSeatNo === 1 ? 2 : 1;
      found.seats.push({
        seatNo: mySeatNo,
        team: trucoTeamOf(mySeatNo),
        studentId: user.id,
        sessionId: session.sessionId,
        isBot: false,
      });
      found.seats.sort((a, b) => a.seatNo - b.seatNo);
      sessionToTrucoTable.set(session.sessionId, found.tableId);
      clearTrucoTimers(found);
      found.phase = 'PLAYING';
      found.match = createTrucoMatch(found.config.points, 2);
      found.phaseDeadline = isoAfterMs((found.turnTimeoutSeconds ?? 30) * 1000);
      found.version += 1;
      broadcastTrucoTable(found);
      res.status(200).json(trucoTableToWire(found, mySeatNo));
      return;
    }

    const mySeatNo = requestedTeam === 1 ? 2 : 1;
    const botSeatNo = mySeatNo === 1 ? 2 : 1;
    const tableId = nextTableId++;
    const table = {
      tableId,
      courseId: session.courseId,
      roomId: room.room_id,
      config: room.config,
      turnTimeoutSeconds: room.turn_timeout_seconds ?? 30,
      phase: 'WAITING',
      phaseDeadline: isoAfterMs((room.config.wait_seconds ?? 300) * 1000),
      version: 1,
      inviteCode: generateInviteCode(),
      seats: [
        {
          seatNo: mySeatNo,
          team: trucoTeamOf(mySeatNo),
          studentId: user.id,
          sessionId: session.sessionId,
          isBot: false,
        },
      ],
      seatBySession: new Map([[session.sessionId, mySeatNo]]),
      match: null,
      subscribers: new Set(),
      botJoinTimer: null,
      botTurnTimer: null,
    };
    trucoTables.set(tableId, table);
    sessionToTrucoTable.set(session.sessionId, tableId);

    // Bot opponent fills the 1vs1 table after ~3s
    table.botJoinTimer = setTimeout(() => {
      table.botJoinTimer = null;
      if (table.phase !== 'WAITING' || table.seats.length !== 1) return;
      table.seats.push({
        seatNo: botSeatNo,
        team: trucoTeamOf(botSeatNo),
        studentId: 'bot-truco-1',
        sessionId: null,
        isBot: true,
      });
      table.seats.sort((a, b) => a.seatNo - b.seatNo);
      table.phase = 'PLAYING';
      table.match = createTrucoMatch(table.config.points, 2);
      table.phaseDeadline = isoAfterMs((table.turnTimeoutSeconds ?? 30) * 1000);
      table.version += 1;
      broadcastTrucoTable(table);
      scheduleTrucoBotIfTurn(table);
    }, trucoBotJoinMs);
    table.botJoinTimer.unref?.();

    res.status(200).json(trucoTableToWire(table, mySeatNo));
  });

  app.delete('/api/market/courses/:courseId/casino/sessions/:sessionId/truco/seat', (req, res) => {
    const user = requireSession(req, res);
    if (!user) return;
    const session = findOwnSession(req, res, user);
    if (!session) return;

    const tableId = sessionToTrucoTable.get(session.sessionId);
    const table = tableId !== undefined ? trucoTables.get(tableId) : undefined;
    if (!table) {
      sendProblem(res, 404, 'casino-table-not-found', 'La sesión no está sentada en una mesa.');
      return;
    }
    if (table.phase !== 'WAITING') {
      sendProblem(
        res,
        409,
        'casino-table-state-conflict',
        'La partida ya arrancó; tenés que abandonarla.',
      );
      return;
    }

    clearTrucoTimers(table);
    const mySeatNo = table.seatBySession.get(session.sessionId) ?? null;
    table.seats = table.seats.filter(s => s.sessionId !== session.sessionId);
    sessionToTrucoTable.delete(session.sessionId);
    table.version += 1;
    broadcastTrucoTable(table);
    res.status(200).json(trucoTableToWire(table, mySeatNo));
  });

  app.get('/api/market/courses/:courseId/casino/sessions/:sessionId/truco/table', (req, res) => {
    const user = requireSession(req, res);
    if (!user) return;
    const session = findOwnSession(req, res, user);
    if (!session) return;

    const tableId = sessionToTrucoTable.get(session.sessionId);
    const table = tableId !== undefined ? trucoTables.get(tableId) : undefined;
    if (!table) {
      sendProblem(res, 404, 'casino-table-not-found', 'La sesión no está sentada en una mesa.');
      return;
    }
    const mySeatNo = table.seatBySession.get(session.sessionId) ?? null;
    res.status(200).json(trucoTableToWire(table, mySeatNo));
  });

  app.get('/api/market/courses/:courseId/casino/sessions/:sessionId/truco/stream', (req, res) => {
    const user = requireSession(req, res);
    if (!user) return;
    const session = findOwnSession(req, res, user);
    if (!session) return;

    const tableId = sessionToTrucoTable.get(session.sessionId);
    const table = tableId !== undefined ? trucoTables.get(tableId) : undefined;
    if (!table) {
      sendProblem(res, 404, 'casino-table-not-found', 'La sesión no está sentada en una mesa.');
      return;
    }
    const mySeatNo = table.seatBySession.get(session.sessionId) ?? null;
    const sub = setupSse(req, res, table.subscribers, () => trucoTableToWire(table, mySeatNo));
    sub.seatNo = mySeatNo;
  });

  app.post('/api/market/courses/:courseId/casino/sessions/:sessionId/truco/actions', (req, res) => {
    const user = requireSession(req, res);
    if (!user) return;
    const session = findOwnSession(req, res, user);
    if (!session) return;

    const tableId = sessionToTrucoTable.get(session.sessionId);
    const table = tableId !== undefined ? trucoTables.get(tableId) : undefined;
    const mySeatNo = table?.seatBySession.get(session.sessionId) ?? null;
    if (!table || mySeatNo === null) {
      sendProblem(res, 404, 'casino-table-not-found', 'La sesión no está sentada en una mesa.');
      return;
    }

    const { action, card, version } = req.body ?? {};
    if (!Number.isInteger(version) || version !== table.version) {
      sendProblem(res, 409, 'casino-version-conflict', 'La mesa cambió; actualizando.');
      return;
    }
    if (table.phase !== 'PLAYING' || !table.match) {
      sendProblem(res, 409, 'casino-table-state-conflict', 'La partida todavía no comenzó.');
      return;
    }

    const result = applyTrucoAction(table.match, mySeatNo, action, card);
    if (!result.ok) {
      sendProblem(res, result.status, result.slug, result.detail);
      return;
    }

    session.lastActivityAt = new Date().toISOString();
    table.version += 1;
    if (table.match.finished) {
      settleTrucoMatch(table);
      broadcastTrucoTable(table);
    } else {
      table.phaseDeadline = isoAfterMs((table.turnTimeoutSeconds ?? 30) * 1000);
      broadcastTrucoTable(table);
      scheduleTrucoBotIfTurn(table);
    }

    res.status(200).json(trucoTableToWire(table, mySeatNo));
  });

  app.post('/api/market/courses/:courseId/casino/sessions/:sessionId/truco/abandon', (req, res) => {
    const user = requireSession(req, res);
    if (!user) return;
    const session = findOwnSession(req, res, user);
    if (!session) return;

    const tableId = sessionToTrucoTable.get(session.sessionId);
    const table = tableId !== undefined ? trucoTables.get(tableId) : undefined;
    const mySeatNo = table?.seatBySession.get(session.sessionId) ?? null;
    if (!table || mySeatNo === null) {
      sendProblem(res, 404, 'casino-table-not-found', 'La sesión no está sentada en una mesa.');
      return;
    }
    if (table.phase !== 'PLAYING' || !table.match || table.match.finished) {
      sendProblem(res, 409, 'casino-table-state-conflict', 'No hay una partida en juego.');
      return;
    }

    table.match.finished = true;
    table.match.winner_team = 1 - trucoTeamOf(mySeatNo);
    table.version += 1;
    settleTrucoMatch(table);
    broadcastTrucoTable(table);
    res.status(200).json(trucoTableToWire(table, mySeatNo));
  });
}
