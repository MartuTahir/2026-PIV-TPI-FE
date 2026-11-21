import { I18nPort } from '../../../core/i18n';
import { bankCoverage } from './casino-room-detail';
import { formatClockTime, plainNumber } from './casino-room-display';
import { CasinoBank, CasinoLive, CasinoRoom, CasinoRoomStatus } from './casino.models';

/**
 * What the bank means for one room of the staff list:
 * - `missing`: a draft or paused room of a game against the bank, and the course has no bank:
 *   tpi-market refuses to publish it;
 * - `over`: a draft or paused room whose round can pay more than the budget: publishing is refused
 *   (`requireBankCovers`, the same figure as the detail);
 * - `short`: a published room whose round can pay more than what is available now: students may
 *   not be able to bet until the bank is topped up.
 */
export type RoomBankState = 'missing' | 'over' | 'short';

/** A state change offered on the card: the button below, or a red item of its menu. */
export type RoomCommand = 'publish' | 'pause' | 'delete';

/**
 * @param room a room of the staff list
 * @param bank the bank of the course, `undefined` while it loads or when it is missing
 * @param bankMissing the course has no bank (`casino-bank-not-configured`)
 * @returns what the bank means for the room, or `null` when it is fine or unknown
 */
export function roomBankState(
  room: CasinoRoom,
  bank: CasinoBank | undefined,
  bankMissing: boolean,
): RoomBankState | null {
  // The truco does not play against the bank.
  if (room.game === 'TRUCO') return null;
  const published = room.status === 'PUBLISHED';
  if (!bank) return bankMissing && !published ? 'missing' : null;
  const coverage = bankCoverage(room, bank);
  if (!coverage) return null;
  if (published) return coverage.need > bank.bankAvailable ? 'short' : null;
  return coverage.need > coverage.budget ? 'over' : null;
}

/** The published rooms whose round the available coins no longer cover, in list order. */
export function shortRooms(
  rooms: readonly CasinoRoom[],
  bank: CasinoBank | undefined,
): CasinoRoom[] {
  return rooms.filter(room => roomBankState(room, bank, false) === 'short');
}

/** The command kept in view under the card: publish a draft, publish a paused room again. */
export function roomMainCommand(status: CasinoRoomStatus | undefined): RoomCommand | null {
  return status === 'DRAFT' || status === 'PAUSED' ? 'publish' : null;
}

/** The red command of the menu: pause a published room, delete one that is not published. */
export function roomDangerCommand(status: CasinoRoomStatus | undefined): RoomCommand {
  return status === 'PUBLISHED' ? 'pause' : 'delete';
}

/** "De 14:00 a 22:00 · 3 sesiones por día", or "Todo el día" without a schedule. */
export function roomScheduleText(room: CasinoRoom, i18n: I18nPort): string {
  const opens = formatClockTime(room.opensAt);
  const closes = formatClockTime(room.closesAt);
  const schedule =
    opens && closes
      ? i18n.t('casino.rooms.schedule', { opens, closes })
      : i18n.t('casino.rooms.allDay');
  const sessions = room.sessionsPerDay;
  if (!sessions) return schedule;
  const perDay =
    sessions === 1
      ? i18n.t('casino.rooms.sessionsPerDayOne')
      : i18n.t('casino.rooms.sessionsPerDayMany', { count: plainNumber(i18n, sessions) });
  return `${schedule} · ${perDay}`;
}

/**
 * Who is playing in the room: "3 alumnos jugando en 1 mesa", "Nadie jugando", or `null` for a
 * draft (nobody can play it) or a room the backend sent without the figure.
 */
export function roomLiveText(room: CasinoRoom, i18n: I18nPort): string | null {
  if (room.status === 'DRAFT' || room.playersNow === undefined) return null;
  const players = room.playersNow;
  if (players === 0) return i18n.t('casino.rooms.live.nobody');
  const who = playersText(players, i18n);
  const tables = room.openTables ?? 0;
  if (tables === 0) return who;
  const where =
    tables === 1
      ? i18n.t('casino.rooms.live.tableOne')
      : i18n.t('casino.rooms.live.tableMany', { count: plainNumber(i18n, tables) });
  return i18n.t('casino.rooms.live.inTables', { who, where });
}

/** "14 alumnos jugando ahora en 4 salas", or "Nadie está jugando ahora". */
export function courseLiveText(live: CasinoLive, i18n: I18nPort): string {
  if (live.playersNow === 0) return i18n.t('casino.rooms.live.nobodyNow');
  const rooms =
    live.roomsWithPlayers === 1
      ? i18n.t('casino.rooms.live.roomOne')
      : i18n.t('casino.rooms.live.roomMany', {
          count: plainNumber(i18n, live.roomsWithPlayers),
        });
  return i18n.t('casino.rooms.live.total', { who: playersText(live.playersNow, i18n), rooms });
}

function playersText(players: number, i18n: I18nPort): string {
  return players === 1
    ? i18n.t('casino.rooms.live.playerOne')
    : i18n.t('casino.rooms.live.playerMany', { count: plainNumber(i18n, players) });
}
