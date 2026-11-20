import {
  SchemaPath,
  SchemaPathTree,
  disabled,
  maxLength,
  required,
  validate,
} from '@angular/forms/signals';

import { requiredText } from '../../../core/forms';
import {
  BlackjackConfig,
  BlackjackPayout,
  CasinoGame,
  CasinoGameConfig,
  CasinoRoom,
  CasinoRoomCreate,
  CasinoRoomWrite,
  CasinoTemplateDifficulty,
  RouletteBetType,
  RouletteConfig,
  TrucoConfig,
  TrucoMode,
} from './casino.models';

export const CASINO_GAMES: readonly CasinoGame[] = ['ROULETTE', 'BLACKJACK', 'TRUCO'];
export const CASINO_DIFFICULTIES: readonly CasinoTemplateDifficulty[] = ['EASY', 'MEDIUM', 'HARD'];
export const ROULETTE_BET_TYPES: readonly RouletteBetType[] = [
  'STRAIGHT',
  'RED',
  'BLACK',
  'EVEN',
  'ODD',
  'LOW',
  'HIGH',
  'DOZEN',
  'COLUMN',
];

/** Players at a full truco table, both teams together. */
export const TRUCO_PLAYERS: Record<TrucoMode, number> = {
  ONE_VS_ONE: 2,
  TWO_VS_TWO: 4,
  THREE_VS_THREE: 6,
};

/** tpi-market `CourseCatalogOfferEntity.NAME_LENGTH`. */
export const ROOM_NAME_MAX_LENGTH = 150;

/** Largest amount of coins or chips any field of a room takes (task #14350). */
export const ROOM_MAX_AMOUNT = 1_000_000;

/** A closed range of whole numbers: `[min, max]`. */
export type WholeRange = readonly [min: number, max: number];

/**
 * The range of every number of the room: the rules of tpi-market (`RouletteConfig`,
 * `BlackjackConfig`, `TrucoConfig`) plus the caps of task #14350. The input refuses a value above
 * the maximum while it is typed; a value below the minimum is an error of the field.
 */
export const ROOM_LIMITS = {
  sessionsPerDay: [1, 20],
  turnTimeoutSeconds: [5, 300],
  idleTimeoutSeconds: [60, 86_400],
  minBuyIn: [1, ROOM_MAX_AMOUNT],
  maxBuyIn: [1, ROOM_MAX_AMOUNT],
  maxCashOut: [1, ROOM_MAX_AMOUNT],
  minBet: [1, ROOM_MAX_AMOUNT],
  maxBet: [1, ROOM_MAX_AMOUNT],
  maxBetPerSpin: [1, ROOM_MAX_AMOUNT],
  payout: [1, 35],
  betCap: [1, ROOM_MAX_AMOUNT],
  seats: [1, 5],
  decks: [1, 8],
  bettingWindowSeconds: [5, 120],
  stake: [1, ROOM_MAX_AMOUNT],
  commissionPercent: [0, 50],
  waitSeconds: [30, 3600],
  disconnectToleranceSeconds: [30, 600],
} as const satisfies Record<string, WholeRange>;

export type RoomLimitKey = keyof typeof ROOM_LIMITS;

/** One roulette bet type as typed: `on` says whether the room offers it. */
export interface BetTypeFormValue {
  on: boolean;
  payout: string;
  /** Optional cap of the type in one spin. */
  maxBet: string;
}

/**
 * Every field of the room form as typed: numbers stay text until the payload is built, and the
 * fields of the three games live side by side so changing the game never loses what was typed.
 */
export interface RoomFormValue {
  game: string;
  template: string;
  name: string;
  /** No schedule: the times below are kept, but not sent nor checked. */
  allDay: boolean;
  /** `HH:mm`, or empty. */
  opensAt: string;
  closesAt: string;
  sessionsPerDay: string;
  /** Not used by the roulette: hidden there, and only sent back on an edit. */
  turnTimeoutSeconds: string;
  idleTimeoutSeconds: string;
  // Roulette and blackjack.
  minBuyIn: string;
  maxBuyIn: string;
  maxCashOut: string;
  minBet: string;
  // Roulette.
  maxBetPerSpin: string;
  betTypes: Record<RouletteBetType, BetTypeFormValue>;
  // Blackjack.
  maxBet: string;
  seats: string;
  blackjackPayout: string;
  allowDouble: boolean;
  allowSplit: boolean;
  allowInsurance: boolean;
  dealerHitsSoft17: boolean;
  decks: string;
  bettingWindowSeconds: string;
  // Truco.
  mode: string;
  points: string;
  /** `yes` or `no`: a two-option selector, not a switch. */
  withFlor: string;
  stake: string;
  commissionPercent: string;
  waitSeconds: string;
  disconnectToleranceSeconds: string;
}

/** What a room and a template have in common: either one fills the form. */
export interface RoomFormSource {
  readonly game: CasinoGame;
  readonly name: string;
  readonly opensAt?: string | null;
  readonly closesAt?: string | null;
  readonly sessionsPerDay?: number | null;
  readonly turnTimeoutSeconds?: number | null;
  readonly idleTimeoutSeconds?: number | null;
  readonly config: CasinoGameConfig;
  readonly template?: CasinoTemplateDifficulty;
}

const text = (value: number | null | undefined): string => String(value ?? '');

function emptyRoomForm(game: CasinoGame): RoomFormValue {
  const betTypes = Object.fromEntries(
    ROULETTE_BET_TYPES.map(type => [type, { on: false, payout: '', maxBet: '' }]),
  ) as Record<RouletteBetType, BetTypeFormValue>;
  return {
    game,
    template: 'EASY',
    name: '',
    allDay: true,
    opensAt: '',
    closesAt: '',
    sessionsPerDay: '',
    turnTimeoutSeconds: '',
    idleTimeoutSeconds: '',
    minBuyIn: '',
    maxBuyIn: '',
    maxCashOut: '',
    minBet: '',
    maxBetPerSpin: '',
    betTypes,
    maxBet: '',
    seats: '',
    blackjackPayout: 'THREE_TO_TWO',
    allowDouble: true,
    allowSplit: true,
    allowInsurance: false,
    dealerHitsSoft17: false,
    decks: '',
    bettingWindowSeconds: '',
    mode: 'ONE_VS_ONE',
    points: '15',
    withFlor: 'no',
    stake: '',
    commissionPercent: '',
    waitSeconds: '',
    disconnectToleranceSeconds: '',
  };
}

/** The form filled from a saved room (edit) or from a template (create). */
export function roomFormFrom(source: RoomFormSource): RoomFormValue {
  const opensAt = source.opensAt?.slice(0, 5) ?? '';
  const closesAt = source.closesAt?.slice(0, 5) ?? '';
  const form: RoomFormValue = {
    ...emptyRoomForm(source.game),
    template: source.template ?? 'EASY',
    name: source.name,
    allDay: opensAt === '' && closesAt === '',
    opensAt,
    closesAt,
    sessionsPerDay: text(source.sessionsPerDay),
    turnTimeoutSeconds: text(source.turnTimeoutSeconds),
    idleTimeoutSeconds: text(source.idleTimeoutSeconds),
  };
  // The config comes from another service: without it the game fields stay empty.
  if (!(source.config as unknown)) return form;
  switch (source.game) {
    case 'ROULETTE': {
      const config = source.config as RouletteConfig;
      for (const type of ROULETTE_BET_TYPES) {
        const payout = config.payoutByType?.[type];
        form.betTypes[type] = {
          on: payout !== undefined && payout !== null,
          payout: text(payout),
          maxBet: text(config.maxBetByType?.[type]),
        };
      }
      return {
        ...form,
        minBuyIn: text(config.minBuyIn),
        maxBuyIn: text(config.maxBuyIn),
        maxCashOut: text(config.maxCashOut),
        minBet: text(config.minBet),
        maxBetPerSpin: text(config.maxBetPerSpin),
      };
    }
    case 'BLACKJACK': {
      const config = source.config as BlackjackConfig;
      return {
        ...form,
        minBuyIn: text(config.minBuyIn),
        maxBuyIn: text(config.maxBuyIn),
        maxCashOut: text(config.maxCashOut),
        minBet: text(config.minBet),
        maxBet: text(config.maxBet),
        seats: text(config.seats),
        blackjackPayout: config.blackjackPayout,
        allowDouble: config.allowDouble,
        allowSplit: config.allowSplit,
        allowInsurance: config.allowInsurance,
        dealerHitsSoft17: config.dealerHitsSoft_17,
        decks: text(config.decks),
        bettingWindowSeconds: text(config.bettingWindowSeconds),
      };
    }
    case 'TRUCO': {
      const config = source.config as TrucoConfig;
      return {
        ...form,
        mode: config.mode,
        points: text(config.points),
        withFlor: config.withFlor ? 'yes' : 'no',
        stake: text(config.stake),
        commissionPercent: text(config.commissionPercent),
        waitSeconds: text(config.waitSeconds),
        disconnectToleranceSeconds: text(config.disconnectToleranceSeconds),
      };
    }
  }
}

/** Roulette types the room offers. */
export const offeredBetTypes = (form: RoomFormValue): RouletteBetType[] =>
  ROULETTE_BET_TYPES.filter(type => form.betTypes[type].on);

function configOf(form: RoomFormValue): CasinoGameConfig {
  const buyIn = {
    minBuyIn: Number(form.minBuyIn),
    maxBuyIn: Number(form.maxBuyIn),
    maxCashOut: Number(form.maxCashOut),
    minBet: Number(form.minBet),
  };
  switch (form.game as CasinoGame) {
    case 'ROULETTE': {
      // A type the room does not offer keeps what was typed on screen, but none of it travels.
      const offered = offeredBetTypes(form);
      return {
        ...buyIn,
        maxBetPerSpin: Number(form.maxBetPerSpin),
        maxBetByType: Object.fromEntries(
          offered
            .filter(type => form.betTypes[type].maxBet.trim() !== '')
            .map(type => [type, Number(form.betTypes[type].maxBet)]),
        ),
        payoutByType: Object.fromEntries(
          offered.map(type => [type, Number(form.betTypes[type].payout)]),
        ),
      };
    }
    case 'BLACKJACK':
      return {
        ...buyIn,
        maxBet: Number(form.maxBet),
        seats: Number(form.seats),
        blackjackPayout: form.blackjackPayout as BlackjackPayout,
        allowDouble: form.allowDouble,
        allowSplit: form.allowSplit,
        allowInsurance: form.allowInsurance,
        dealerHitsSoft_17: form.dealerHitsSoft17,
        decks: Number(form.decks),
        bettingWindowSeconds: Number(form.bettingWindowSeconds),
      };
    case 'TRUCO':
      return {
        mode: form.mode as TrucoMode,
        points: Number(form.points),
        withFlor: form.withFlor === 'yes',
        stake: Number(form.stake),
        commissionPercent: Number(form.commissionPercent),
        waitSeconds: Number(form.waitSeconds),
        disconnectToleranceSeconds: Number(form.disconnectToleranceSeconds),
      };
  }
}

/**
 * The body of an edit, from a form that passed `roomFormSchema`. A roulette sends back the turn
 * time it had: it does not use it, but the update requires it.
 */
export function toRoomWrite(form: RoomFormValue): CasinoRoomWrite {
  return {
    name: form.name.trim(),
    opensAt: form.allDay ? null : form.opensAt || null,
    closesAt: form.allDay ? null : form.closesAt || null,
    sessionsPerDay: Number(form.sessionsPerDay),
    turnTimeoutSeconds: Number(form.turnTimeoutSeconds),
    idleTimeoutSeconds: Number(form.idleTimeoutSeconds),
    config: configOf(form),
  };
}

/**
 * The body of a create. A roulette leaves the turn time out, so tpi-market copies the one of its
 * template.
 */
export function toRoomCreate(form: RoomFormValue): CasinoRoomCreate {
  const { turnTimeoutSeconds, ...write } = toRoomWrite(form);
  return {
    ...write,
    ...(form.game === 'ROULETTE' ? {} : { turnTimeoutSeconds }),
    game: form.game as CasinoGame,
    template: form.template as CasinoTemplateDifficulty,
  };
}

/** A whole number as typed, or `NaN`: comparisons with it are false, so they wait for both sides. */
export const whole = (raw: string): number => (/^\d+$/.test(raw.trim()) ? Number(raw) : Number.NaN);

/**
 * The most the bank may pay on one round, as tpi-market checks it before publishing
 * (`maxRoundPayout`): the roulette pays its largest bet per spin times the best payout it offers;
 * the blackjack reserves its largest bet on every seat (times 4 with split and double, times 2 with
 * one of them, else the natural payout rounded up). `null` for the truco, where the bank does not
 * play, and while a number it needs is not a whole number yet.
 */
export function maxRoundPayout(form: RoomFormValue): number | null {
  if (form.game === 'ROULETTE') {
    const payouts = offeredBetTypes(form).map(type => whole(form.betTypes[type].payout));
    const spin = whole(form.maxBetPerSpin);
    if (!payouts.length || Number.isNaN(spin) || payouts.some(Number.isNaN)) return null;
    return spin * Math.max(...payouts);
  }
  if (form.game === 'BLACKJACK') {
    const bet = whole(form.maxBet);
    const seats = whole(form.seats);
    if (Number.isNaN(bet) || Number.isNaN(seats)) return null;
    const reserve =
      form.allowSplit && form.allowDouble
        ? bet * 4
        : form.allowSplit || form.allowDouble
          ? bet * 2
          : form.blackjackPayout === 'SIX_TO_FIVE'
            ? Math.ceil((bet * 6) / 5)
            : Math.ceil((bet * 3) / 2);
    return reserve * seats;
  }
  return null;
}

/** What a truco match moves, per player of the winning team and for the bank. */
export interface TrucoSplit {
  readonly stake: number;
  /** Coins each winner adds on top of the stake they get back. */
  readonly eachWinner: number;
  /** Coins the bank keeps per match: the commission plus what does not split evenly. */
  readonly bank: number;
}

/**
 * How tpi-market settles a truco match: the losing team loses `stake × players per team`, the
 * commission is that times the percent, rounded up, and each winner gets an equal whole share of
 * the rest; what is left over goes to the bank.
 */
export function settleTruco(stake: number, percent: number, mode: TrucoMode): TrucoSplit {
  const perTeam = (TRUCO_PLAYERS[mode] ?? 2) / 2;
  const lost = stake * perTeam;
  const commission = Math.ceil((lost * percent) / 100);
  const eachWinner = Math.floor((lost - commission) / perTeam);
  return { stake, eachWinner, bank: lost - eachWinner * perTeam };
}

/** What the truco of the form would settle, or `null` while a number is not whole yet. */
export function trucoSplit(form: RoomFormValue): TrucoSplit | null {
  const stake = whole(form.stake);
  const percent = whole(form.commissionPercent);
  if (Number.isNaN(stake) || Number.isNaN(percent)) return null;
  return settleTruco(stake, percent, form.mode as TrucoMode);
}

/** Every number of a value, with the ones not typed as a whole number yet read as 0. */
function zeroUnknown<T>(value: T): T {
  if (typeof value === 'number') return (Number.isNaN(value) ? 0 : value) as T;
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, zeroUnknown(item)]),
  ) as T;
}

/**
 * The room as the form has it now, for the preview: what is not a whole number yet reads as 0,
 * and a room open all day says it is open now, as the list of rooms says it to a student.
 */
export function previewRoom(form: RoomFormValue): CasinoRoom {
  const write = zeroUnknown(toRoomWrite(form));
  return {
    ...write,
    roomId: 0,
    openNow: form.allDay ? true : undefined,
    game: form.game,
  } as CasinoRoom;
}

/** Steps of the room editor, in order. */
export type RoomStep = 'game' | 'room' | 'coins' | 'rules' | 'review';
export const ROOM_STEPS: readonly RoomStep[] = ['game', 'room', 'coins', 'rules', 'review'];

/** A field of the form that can hold an error, by its key or, for a bet type, `betTypes.<TYPE>`. */
export type RoomFieldKey = Exclude<keyof RoomFormValue, 'betTypes'> | 'betTypes';

/**
 * The fields each step checks before moving on. Every game lists all of its own; the schema only
 * checks the ones of the picked game, so a field of another game is never invalid.
 */
export const ROOM_STEP_FIELDS: Record<RoomStep, readonly RoomFieldKey[]> = {
  game: [],
  room: ['name', 'sessionsPerDay', 'opensAt', 'closesAt'],
  coins: [
    'minBuyIn',
    'maxBuyIn',
    'maxCashOut',
    'minBet',
    'maxBet',
    'maxBetPerSpin',
    'stake',
    'commissionPercent',
  ],
  rules: [
    'bettingWindowSeconds',
    'turnTimeoutSeconds',
    'idleTimeoutSeconds',
    'waitSeconds',
    'disconnectToleranceSeconds',
    'betTypes',
    'seats',
    'decks',
  ],
  review: [],
};

/** What a rule reads of the other fields of the form. */
interface ReadsFields {
  valueOf<T>(path: SchemaPath<T>): T;
}

/** The step that holds a field. */
export function stepOfField(field: RoomFieldKey): RoomStep {
  return ROOM_STEPS.find(step => ROOM_STEP_FIELDS[step].includes(field)) ?? 'room';
}

/**
 * The rules tpi-market checks (`CasinoRoomCreateDto`, `RouletteConfig`, `BlackjackConfig`,
 * `TrucoConfig`) and the caps of task #14350, so the teacher reads them next to the field instead
 * of after saving. Only the fields of the picked game are checked. Error kinds are keys of
 * `casino.form.errors`; `range` reads its bounds from `ROOM_LIMITS`.
 */
export function roomFormSchema(path: SchemaPathTree<RoomFormValue>): void {
  const isGame = (game: string, games?: readonly CasinoGame[]): boolean =>
    !games || games.includes(game as CasinoGame);

  /** A whole number within `range`; only checked for `games` when given, and when `applies`. */
  const number = (
    field: SchemaPath<string>,
    range: WholeRange,
    options: {
      games?: readonly CasinoGame[];
      optional?: boolean;
      applies?: (ctx: ReadsFields) => boolean;
    } = {},
  ): void => {
    const checked = (ctx: ReadsFields): boolean =>
      isGame(ctx.valueOf(path.game), options.games) && (options.applies?.(ctx) ?? true);
    // The built-in rule also marks the field as required for the kit input.
    if (!options.optional) required(field, { when: ctx => checked(ctx) });
    validate(field, ctx => {
      if (!checked(ctx)) return null;
      const raw = ctx.value().trim();
      if (raw === '') return null;
      const typed = whole(raw);
      if (Number.isNaN(typed)) return { kind: 'integer' };
      return typed < range[0] || typed > range[1] ? { kind: 'range' } : null;
    });
  };
  /** `field` may not be lower than `floor`, once both are whole numbers. */
  const notBelow = (
    field: SchemaPath<string>,
    floor: SchemaPath<string>,
    kind: string,
    games: readonly CasinoGame[],
  ): void => {
    validate(field, ctx =>
      isGame(ctx.valueOf(path.game), games) && whole(ctx.value()) < whole(ctx.valueOf(floor))
        ? { kind }
        : null,
    );
  };
  const banked: readonly CasinoGame[] = ['ROULETTE', 'BLACKJACK'];
  const roulette: readonly CasinoGame[] = ['ROULETTE'];
  const blackjack: readonly CasinoGame[] = ['BLACKJACK'];
  const truco: readonly CasinoGame[] = ['TRUCO'];
  const turns: readonly CasinoGame[] = ['BLACKJACK', 'TRUCO'];

  requiredText(path.name);
  maxLength(path.name, ROOM_NAME_MAX_LENGTH);

  // A schedule needs both times, and two different ones (the same time would never open).
  const scheduled = (ctx: ReadsFields): boolean => !ctx.valueOf(path.allDay);
  required(path.opensAt, { when: ctx => scheduled(ctx) });
  required(path.closesAt, { when: ctx => scheduled(ctx) });
  validate(path.closesAt, ctx =>
    scheduled(ctx) && ctx.value() !== '' && ctx.value() === ctx.valueOf(path.opensAt)
      ? { kind: 'sameTime' }
      : null,
  );

  number(path.sessionsPerDay, ROOM_LIMITS.sessionsPerDay);
  // The roulette has no turns: the field is hidden there and its saved value goes back untouched.
  number(path.turnTimeoutSeconds, ROOM_LIMITS.turnTimeoutSeconds, { games: turns });
  number(path.idleTimeoutSeconds, ROOM_LIMITS.idleTimeoutSeconds);

  number(path.minBuyIn, ROOM_LIMITS.minBuyIn, { games: banked });
  number(path.maxBuyIn, ROOM_LIMITS.maxBuyIn, { games: banked });
  notBelow(path.maxBuyIn, path.minBuyIn, 'belowMin', banked);
  number(path.maxCashOut, ROOM_LIMITS.maxCashOut, { games: banked });
  notBelow(path.maxCashOut, path.maxBuyIn, 'belowBuyIn', banked);
  number(path.minBet, ROOM_LIMITS.minBet, { games: banked });
  // A smallest bet above the largest buy-in could never be played (blackjack today; roulette with #14350).
  validate(path.minBet, ctx =>
    isGame(ctx.valueOf(path.game), banked) && whole(ctx.value()) > whole(ctx.valueOf(path.maxBuyIn))
      ? { kind: 'aboveBuyIn' }
      : null,
  );

  number(path.maxBetPerSpin, ROOM_LIMITS.maxBetPerSpin, { games: roulette });
  notBelow(path.maxBetPerSpin, path.minBet, 'belowMin', roulette);
  validate(path.betTypes, ctx =>
    ctx.valueOf(path.game) === 'ROULETTE' && ROULETTE_BET_TYPES.every(type => !ctx.value()[type].on)
      ? { kind: 'noTypes' }
      : null,
  );
  for (const type of ROULETTE_BET_TYPES) {
    const bet = path.betTypes[type];
    // A type the room does not offer keeps its values, greyed out, and is not checked.
    disabled(bet.payout, ctx => !ctx.valueOf(bet.on));
    disabled(bet.maxBet, ctx => !ctx.valueOf(bet.on));
    const offered = (ctx: ReadsFields): boolean => ctx.valueOf(bet.on);
    number(bet.payout, ROOM_LIMITS.payout, { games: roulette, applies: offered });
    number(bet.maxBet, ROOM_LIMITS.betCap, { games: roulette, applies: offered, optional: true });
    // The cap of an offered type stays between the smallest bet and the largest of a spin.
    validate(bet.maxBet, ctx => {
      if (ctx.valueOf(path.game) !== 'ROULETTE' || !ctx.valueOf(bet.on)) return null;
      const cap = whole(ctx.value());
      return cap < whole(ctx.valueOf(path.minBet)) || cap > whole(ctx.valueOf(path.maxBetPerSpin))
        ? { kind: 'typeCap' }
        : null;
    });
  }

  number(path.maxBet, ROOM_LIMITS.maxBet, { games: blackjack });
  notBelow(path.maxBet, path.minBet, 'belowMin', blackjack);
  number(path.seats, ROOM_LIMITS.seats, { games: blackjack });
  number(path.decks, ROOM_LIMITS.decks, { games: blackjack });
  number(path.bettingWindowSeconds, ROOM_LIMITS.bettingWindowSeconds, { games: blackjack });

  number(path.stake, ROOM_LIMITS.stake, { games: truco });
  number(path.commissionPercent, ROOM_LIMITS.commissionPercent, { games: truco });
  number(path.waitSeconds, ROOM_LIMITS.waitSeconds, { games: truco });
  number(path.disconnectToleranceSeconds, ROOM_LIMITS.disconnectToleranceSeconds, {
    games: truco,
  });
}
