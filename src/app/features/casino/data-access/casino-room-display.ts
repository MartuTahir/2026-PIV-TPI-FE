import { formatPlatformNumber } from '../../../core/format';
import { I18nPort } from '../../../core/i18n';
import { snakeToCamel } from '../../../core/utils/case-converter.util';
import { CasinoRoom } from './casino.models';

/** One parameter of a room in plain language; the shape `generic-data-list` takes. */
export interface RoomFact {
  readonly label: string;
  readonly value: string;
}

/** Whether a published room is currently open and the translated badge/status text for it. */
export interface RoomOpenStatus {
  readonly open: boolean;
  readonly label: string;
}

export type Unit = 'coin' | 'chip' | 'second' | 'minute';

const ARGENTINA_TIME_ZONE = 'America/Argentina/Buenos_Aires';
const CLOCK_PATTERN = /^(\d{1,2}):(\d{2})/;

/** `THREE_TO_TWO` to `threeToTwo`: the dictionary key of a wire enum value. */
export function enumKey(value: string): string {
  return snakeToCamel(value.toLowerCase());
}

/** Extracts `HH:mm` from an `HH:mm` or `HH:mm:ss` clock string, or `null` when absent/malformed. */
export function formatClockTime(time: string | null | undefined): string | null {
  if (!time) return null;
  const match = CLOCK_PATTERN.exec(time.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/** Minutes since midnight in Argentina business time (`America/Argentina/Buenos_Aires`). */
export function argentinaMinutesOfDay(now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: ARGENTINA_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const hours = Number(parts.find(part => part.type === 'hour')?.value ?? '0') % 24;
  const minutes = Number(parts.find(part => part.type === 'minute')?.value ?? '0');
  return hours * 60 + minutes;
}

/**
 * Evaluates whether `now` (in Argentina business time) falls within `[opensAt, closesAt)`.
 * Handles both same-day windows (e.g. 18:00–23:00) and overnight windows (e.g. 22:00–02:00).
 * A room without both times is open all day.
 */
export function isWithinSchedule(
  opensAt: string | null | undefined,
  closesAt: string | null | undefined,
  now: Date = new Date(),
): boolean {
  const start = parseClockMinutes(opensAt);
  const end = parseClockMinutes(closesAt);
  if (start === null || end === null || start === end) return true;
  const current = argentinaMinutesOfDay(now);
  return start < end ? current >= start && current < end : current >= start || current < end;
}

/**
 * Whether a room can be played at `now`:
 * - Draft or paused rooms are never open.
 * - A room with a schedule is evaluated against `opensAt`/`closesAt` in Argentina time, the same
 *   rule the backend uses for `openNow`, so the answer follows the clock instead of the moment the
 *   room was read.
 * - Without a schedule, the backend `openNow` flag (student endpoints) decides; staff views without
 *   it count the room as open all day.
 */
export function isRoomOpenNow(room: CasinoRoom, now: Date = new Date()): boolean {
  if (room.status && room.status !== 'PUBLISHED') return false;
  const start = parseClockMinutes(room.opensAt);
  const end = parseClockMinutes(room.closesAt);
  const scheduled = start !== null && end !== null && start !== end;
  if (!scheduled && room.openNow !== undefined) return room.openNow;
  return isWithinSchedule(room.opensAt, room.closesAt, now);
}

/**
 * Student-facing open/closed status text for a room:
 * `"Abierta"` when open, `"Cerrada · abre a las HH:MM"` when closed with a schedule, or
 * `"Cerrada ahora"` when closed without a known opening time.
 */
export function roomOpenStatus(
  room: CasinoRoom,
  i18n: I18nPort,
  now: Date = new Date(),
): RoomOpenStatus {
  if (isRoomOpenNow(room, now)) {
    return { open: true, label: i18n.t('casino.rooms.open') };
  }
  const time = formatClockTime(room.opensAt);
  return {
    open: false,
    label: time ? i18n.t('casino.rooms.closedOpensAt', { time }) : i18n.t('casino.rooms.closedNow'),
  };
}

function parseClockMinutes(time: string | null | undefined): number | null {
  const formatted = formatClockTime(time);
  if (!formatted) return null;
  const [hours, minutes] = formatted.split(':').map(Number);
  return hours * 60 + minutes;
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
 * The two key facts shown on a room card (entry and bet/match). Secondary rules live behind the
 * room detail ("Reglas"). Falls back to the schedule if a room arrives without config.
 */
export function roomHighlights(room: CasinoRoom, i18n: I18nPort): RoomFact[] {
  const w = wording(i18n);
  if (!(room.config as unknown)) {
    return [w.fact('schedule', w.schedule(room))];
  }
  switch (room.game) {
    case 'ROULETTE':
      return [
        w.fact('buyIn', w.range('coin', room.config.minBuyIn, room.config.maxBuyIn)),
        w.fact('betPerSpin', w.range('chip', room.config.minBet, room.config.maxBetPerSpin)),
      ];
    case 'BLACKJACK':
      return [
        w.fact('buyIn', w.range('coin', room.config.minBuyIn, room.config.maxBuyIn)),
        w.fact('bet', w.range('chip', room.config.minBet, room.config.maxBet)),
      ];
    case 'TRUCO':
      return [
        w.fact('stake', w.count('coin', room.config.stake)),
        w.fact(
          'mode',
          w.t('detail.trucoSummary', {
            mode: w.t(`mode.${enumKey(room.config.mode)}`),
            points: w.t('value.points', { n: room.config.points }),
          }),
        ),
      ];
  }
}
