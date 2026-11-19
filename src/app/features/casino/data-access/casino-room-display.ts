import { formatPlatformNumber } from '../../../core/format';
import { I18nPort } from '../../../core/i18n';
import { snakeToCamel } from '../../../core/utils/case-converter.util';
import { BlackjackConfig, CasinoRoom, RouletteConfig, TrucoConfig } from './casino.models';

/** One parameter of a room in plain language; the shape `generic-data-list` takes. */
export interface RoomFact {
  readonly label: string;
  readonly value: string;
}

/** Parameters that belong together, under a heading. */
export interface RoomFactGroup {
  readonly title: string;
  readonly facts: RoomFact[];
}

export type Unit = 'coin' | 'chip' | 'second' | 'minute';

/** `THREE_TO_TWO` to `threeToTwo`: the dictionary key of a wire enum value. */
export function enumKey(value: string): string {
  return snakeToCamel(value.toLowerCase());
}

/** The texts every room builds its facts from, in the active language. */
interface Wording {
  t(key: string, params?: Record<string, string | number>): string;
  num(value: number): string;
  count(unit: Unit, value: number): string;
  fact(label: string, value: string): RoomFact;
  group(title: string, facts: RoomFact[]): RoomFactGroup;
  range(unit: 'coin' | 'chip', min: number, max: number): string;
  yesNo(value: boolean): string;
  duration(seconds: number | null | undefined): string;
  schedule(room: CasinoRoom): string;
  sessions(room: CasinoRoom): string;
}

function wording(i18n: I18nPort): Wording {
  const t = (key: string, params?: Record<string, string | number>): string =>
    i18n.t(`casino.${key}`, params);
  const num = (value: number): string => formatPlatformNumber(value, undefined, i18n.locale());
  const count = (unit: Unit, value: number): string =>
    t(`value.${unit}${value === 1 ? 'One' : 'Other'}`, { n: num(value) });
  const fact = (label: string, value: string): RoomFact => ({ label: t(`config.${label}`), value });
  const group = (title: string, facts: RoomFact[]): RoomFactGroup => ({
    title: t(`groups.${title}`),
    facts,
  });
  return {
    t,
    num,
    count,
    fact,
    group,
    range: (unit: 'coin' | 'chip', min: number, max: number): string =>
      t(`value.${unit}Range`, { min: num(min), max: num(max) }),
    yesNo: (value: boolean): string => t(value ? 'value.yes' : 'value.no'),
    duration: (seconds: number | null | undefined): string => {
      if (seconds === null || seconds === undefined) return t('value.noLimit');
      return seconds >= 60 && seconds % 60 === 0
        ? count('minute', seconds / 60)
        : count('second', seconds);
    },
    schedule: (room: CasinoRoom): string =>
      room.opensAt && room.closesAt
        ? t('value.schedule', { from: room.opensAt.slice(0, 5), to: room.closesAt.slice(0, 5) })
        : t('value.allDay'),
    sessions: (room: CasinoRoom): string =>
      room.sessionsPerDay === null || room.sessionsPerDay === undefined
        ? t('value.noLimit')
        : num(room.sessionsPerDay),
  };
}

/** A coin amount with its unit, "1.000 monedas" or "1 moneda", in the active language. */
export function coinAmount(i18n: I18nPort, value: number): string {
  return wording(i18n).count('coin', value);
}

/** An amount with its unit, "1.000 fichas" or "1 segundo", in the active language. */
export function unitAmount(i18n: I18nPort, unit: Unit, value: number): string {
  return wording(i18n).count(unit, value);
}

/** A time in minutes when it is a whole number of them, "10 minutos", else in seconds. */
export function durationText(i18n: I18nPort, seconds: number): string {
  return wording(i18n).duration(seconds);
}

/** A number in the format of the active language, "1.000". */
export function plainNumber(i18n: I18nPort, value: number): string {
  return wording(i18n).num(value);
}

/**
 * What someone needs to know before opening a room: the buy-in, the bets and the main rule of its
 * game, then when it can be played. For the cards of the room list.
 */
export function roomHighlights(room: CasinoRoom, i18n: I18nPort): RoomFact[] {
  const w = wording(i18n);
  const always = [w.fact('schedule', w.schedule(room)), w.fact('sessionsPerDay', w.sessions(room))];
  // The config comes from another service: a room without it still lists its schedule.
  if (!(room.config as unknown)) return always;
  switch (room.game) {
    case 'ROULETTE':
      return [
        w.fact('buyIn', w.range('coin', room.config.minBuyIn, room.config.maxBuyIn)),
        w.fact('betPerSpin', w.range('chip', room.config.minBet, room.config.maxBetPerSpin)),
        w.fact('maxCashOut', w.count('coin', room.config.maxCashOut)),
        ...always,
      ];
    case 'BLACKJACK':
      return [
        w.fact('buyIn', w.range('coin', room.config.minBuyIn, room.config.maxBuyIn)),
        w.fact('bet', w.range('chip', room.config.minBet, room.config.maxBet)),
        w.fact('blackjackPayout', w.t(`payout.${enumKey(room.config.blackjackPayout)}`)),
        ...always,
      ];
    case 'TRUCO':
      return [
        w.fact('mode', w.t(`mode.${enumKey(room.config.mode)}`)),
        w.fact('points', w.t('value.points', { n: room.config.points })),
        w.fact('withFlor', w.yesNo(room.config.withFlor)),
        w.fact('stake', w.count('coin', room.config.stake)),
        ...always,
      ];
  }
}

/** Every parameter of a room, grouped by what it governs in its game. */
export function roomDetailGroups(room: CasinoRoom, i18n: I18nPort): RoomFactGroup[] {
  const w = wording(i18n);
  const general = w.group('general', [
    w.fact('game', w.t(`game.${enumKey(room.game)}`)),
    w.fact('schedule', w.schedule(room)),
    w.fact('sessionsPerDay', w.sessions(room)),
    w.fact('idleTimeout', w.duration(room.idleTimeoutSeconds)),
  ]);
  if (!(room.config as unknown)) return [general];
  switch (room.game) {
    case 'ROULETTE':
      return [general, ...rouletteGroups(room.config, w)];
    case 'BLACKJACK':
      return [general, ...blackjackGroups(room.config, room.turnTimeoutSeconds, w)];
    case 'TRUCO':
      return [general, ...trucoGroups(room.config, room.turnTimeoutSeconds, w)];
  }
}

function buyInGroup(config: RouletteConfig | BlackjackConfig, w: Wording): RoomFactGroup {
  return w.group('buyIn', [
    w.fact('minBuyIn', w.count('coin', config.minBuyIn)),
    w.fact('maxBuyIn', w.count('coin', config.maxBuyIn)),
    w.fact('maxCashOut', w.count('coin', config.maxCashOut)),
  ]);
}

function rouletteGroups(config: RouletteConfig, w: Wording): RoomFactGroup[] {
  const caps: Record<string, number | undefined> = config.maxBetByType ?? {};
  return [
    buyInGroup(config, w),
    w.group('bets', [
      w.fact('minBet', w.count('chip', config.minBet)),
      w.fact('maxBetPerSpin', w.count('chip', config.maxBetPerSpin)),
    ]),
    w.group(
      'betTypes',
      Object.entries(config.payoutByType ?? {}).map(([type, payout]) => {
        const cap = caps[type];
        return {
          label: w.t(`betType.${enumKey(type)}`),
          value:
            cap === undefined
              ? w.t('value.payout', { n: payout })
              : w.t('value.payoutWithCap', { n: payout, max: w.count('chip', cap) }),
        };
      }),
    ),
  ];
}

function blackjackGroups(
  config: BlackjackConfig,
  turnTimeoutSeconds: number | null | undefined,
  w: Wording,
): RoomFactGroup[] {
  return [
    buyInGroup(config, w),
    w.group('table', [w.fact('seats', w.num(config.seats)), w.fact('decks', w.num(config.decks))]),
    w.group('bets', [
      w.fact('minBet', w.count('chip', config.minBet)),
      w.fact('maxBet', w.count('chip', config.maxBet)),
    ]),
    w.group('payouts', [
      w.fact('blackjackPayout', w.t(`payout.${enumKey(config.blackjackPayout)}`)),
    ]),
    w.group('rules', [
      w.fact('allowDouble', w.yesNo(config.allowDouble)),
      w.fact('allowSplit', w.yesNo(config.allowSplit)),
      w.fact('allowInsurance', w.yesNo(config.allowInsurance)),
      w.fact('dealerHitsSoft17', w.yesNo(config.dealerHitsSoft_17)),
    ]),
    w.group('times', [
      w.fact('bettingWindow', w.duration(config.bettingWindowSeconds)),
      w.fact('turnTimeout', w.duration(turnTimeoutSeconds)),
    ]),
  ];
}

function trucoGroups(
  config: TrucoConfig,
  turnTimeoutSeconds: number | null | undefined,
  w: Wording,
): RoomFactGroup[] {
  return [
    w.group('match', [
      w.fact('mode', w.t(`mode.${enumKey(config.mode)}`)),
      w.fact('points', w.t('value.points', { n: config.points })),
      w.fact('withFlor', w.yesNo(config.withFlor)),
    ]),
    w.group('stake', [
      w.fact('stake', w.count('coin', config.stake)),
      w.fact('commission', w.t('value.percent', { n: config.commissionPercent })),
    ]),
    w.group('waits', [
      w.fact('waitSeconds', w.duration(config.waitSeconds)),
      w.fact('disconnectTolerance', w.duration(config.disconnectToleranceSeconds)),
      w.fact('turnTimeout', w.duration(turnTimeoutSeconds)),
    ]),
  ];
}
