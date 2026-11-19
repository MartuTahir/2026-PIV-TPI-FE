import { SchemaPath, SchemaPathTree, maxLength, required, validate } from '@angular/forms/signals';

import { requiredText } from '../../../core/forms';
import {
  BlackjackConfig,
  BlackjackPayout,
  CasinoGame,
  CasinoGameConfig,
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

/** tpi-market `CourseCatalogOfferEntity.NAME_LENGTH`. */
export const ROOM_NAME_MAX_LENGTH = 150;

/** One roulette bet type as typed: no payout means the type is not offered. */
export interface BetTypeFormValue {
  payout: string;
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
  /** `HH:mm`, or empty. */
  opensAt: string;
  closesAt: string;
  sessionsPerDay: string;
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
    ROULETTE_BET_TYPES.map(type => [type, { payout: '', maxBet: '' }]),
  ) as Record<RouletteBetType, BetTypeFormValue>;
  return {
    game,
    template: 'EASY',
    name: '',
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
  const form: RoomFormValue = {
    ...emptyRoomForm(source.game),
    template: source.template ?? 'EASY',
    name: source.name,
    opensAt: source.opensAt?.slice(0, 5) ?? '',
    closesAt: source.closesAt?.slice(0, 5) ?? '',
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
        form.betTypes[type] = {
          payout: text(config.payoutByType?.[type]),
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

function configOf(form: RoomFormValue): CasinoGameConfig {
  const buyIn = {
    minBuyIn: Number(form.minBuyIn),
    maxBuyIn: Number(form.maxBuyIn),
    maxCashOut: Number(form.maxCashOut),
    minBet: Number(form.minBet),
  };
  switch (form.game as CasinoGame) {
    case 'ROULETTE': {
      // A type without a payout is not offered, so its cap does not travel either.
      const offered = ROULETTE_BET_TYPES.filter(type => form.betTypes[type].payout.trim() !== '');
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

/** The body both the create and the edit send, from a form that passed `roomFormSchema`. */
export function toRoomWrite(form: RoomFormValue): CasinoRoomWrite {
  return {
    name: form.name.trim(),
    opensAt: form.opensAt || null,
    closesAt: form.closesAt || null,
    sessionsPerDay: Number(form.sessionsPerDay),
    turnTimeoutSeconds: Number(form.turnTimeoutSeconds),
    idleTimeoutSeconds: Number(form.idleTimeoutSeconds),
    config: configOf(form),
  };
}

/** A whole number as typed, or `NaN`: comparisons with it are false, so they wait for both sides. */
const whole = (raw: string): number => (/^\d+$/.test(raw.trim()) ? Number(raw) : Number.NaN);

/**
 * The rules tpi-market checks (`CasinoRoomCreateDto`, `RouletteConfig`, `BlackjackConfig`,
 * `TrucoConfig`), so the teacher reads them next to the field instead of after saving. Only the
 * fields of the picked game are checked. Error kinds are keys of `casino.form.errors`.
 */
export function roomFormSchema(path: SchemaPathTree<RoomFormValue>): void {
  /** A whole number of `min` or more, up to `max`; only checked for `games` when given. */
  const number = (
    field: SchemaPath<string>,
    min: number,
    options: { max?: number; games?: readonly CasinoGame[]; optional?: boolean } = {},
  ): void => {
    const applies = (game: string): boolean =>
      !options.games || options.games.includes(game as CasinoGame);
    // The built-in rule also marks the field as required for the kit input.
    if (!options.optional) required(field, { when: ctx => applies(ctx.valueOf(path.game)) });
    validate(field, ctx => {
      if (!applies(ctx.valueOf(path.game))) return null;
      const raw = ctx.value().trim();
      if (raw === '') return null;
      const typed = whole(raw);
      if (Number.isNaN(typed)) return { kind: 'integer' };
      if (options.max !== undefined) {
        return typed < min || typed > options.max ? { kind: 'range' } : null;
      }
      return typed < min ? { kind: 'min' } : null;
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
      games.includes(ctx.valueOf(path.game) as CasinoGame) &&
      whole(ctx.value()) < whole(ctx.valueOf(floor))
        ? { kind }
        : null,
    );
  };
  const banked: readonly CasinoGame[] = ['ROULETTE', 'BLACKJACK'];
  const roulette: readonly CasinoGame[] = ['ROULETTE'];
  const blackjack: readonly CasinoGame[] = ['BLACKJACK'];
  const truco: readonly CasinoGame[] = ['TRUCO'];

  requiredText(path.name);
  maxLength(path.name, ROOM_NAME_MAX_LENGTH);
  // Both times or none: one alone is not a schedule.
  validate(path.closesAt, ctx =>
    (ctx.value() === '') !== (ctx.valueOf(path.opensAt) === '') ? { kind: 'pair' } : null,
  );
  number(path.sessionsPerDay, 1);
  number(path.turnTimeoutSeconds, 1);
  number(path.idleTimeoutSeconds, 1);

  number(path.minBuyIn, 1, { games: banked });
  number(path.maxBuyIn, 1, { games: banked });
  notBelow(path.maxBuyIn, path.minBuyIn, 'belowMin', banked);
  number(path.maxCashOut, 1, { games: banked });
  notBelow(path.maxCashOut, path.maxBuyIn, 'belowBuyIn', banked);
  number(path.minBet, 1, { games: banked });

  number(path.maxBetPerSpin, 1, { games: roulette });
  notBelow(path.maxBetPerSpin, path.minBet, 'belowMin', roulette);
  validate(path.betTypes, ctx =>
    ctx.valueOf(path.game) === 'ROULETTE' &&
    ROULETTE_BET_TYPES.every(type => ctx.value()[type].payout.trim() === '')
      ? { kind: 'noTypes' }
      : null,
  );
  for (const type of ROULETTE_BET_TYPES) {
    const bet = path.betTypes[type];
    number(bet.payout, 1, { games: roulette, optional: true });
    number(bet.maxBet, 1, { games: roulette, optional: true });
    // The cap of an offered type stays between the smallest bet and the largest of a spin.
    validate(bet.maxBet, ctx => {
      if (ctx.valueOf(path.game) !== 'ROULETTE' || ctx.valueOf(bet.payout).trim() === '')
        return null;
      const cap = whole(ctx.value());
      return cap < whole(ctx.valueOf(path.minBet)) || cap > whole(ctx.valueOf(path.maxBetPerSpin))
        ? { kind: 'typeCap' }
        : null;
    });
  }

  number(path.maxBet, 1, { games: blackjack });
  notBelow(path.maxBet, path.minBet, 'belowMin', blackjack);
  number(path.seats, 1, { max: 5, games: blackjack });
  number(path.decks, 1, { max: 8, games: blackjack });
  number(path.bettingWindowSeconds, 5, { max: 120, games: blackjack });

  number(path.stake, 1, { games: truco });
  number(path.commissionPercent, 0, { max: 50, games: truco });
  number(path.waitSeconds, 30, { max: 3600, games: truco });
  number(path.disconnectToleranceSeconds, 30, { max: 600, games: truco });
}
