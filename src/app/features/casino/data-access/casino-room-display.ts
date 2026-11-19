import { formatPlatformNumber } from '../../../core/format';
import { I18nPort } from '../../../core/i18n';
import { snakeToCamel } from '../../../core/utils/case-converter.util';
import { CasinoRoom } from './casino.models';

/** One parameter of a room in plain language; the shape `generic-data-list` takes. */
export interface RoomFact {
  readonly label: string;
  readonly value: string;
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
  return {
    t,
    num,
    count,
    fact,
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
