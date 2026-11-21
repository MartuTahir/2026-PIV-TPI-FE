import { I18nPort } from '../../../core/i18n';
import { coinAmount, durationText, enumKey, plainNumber, unitAmount } from './casino-room-display';
import { ROULETTE_BET_TYPES, maxRoundPayout, roomFormFrom } from './casino-room-form';
import { CasinoBank, CasinoRoom, RouletteBetType } from './casino.models';

/** One cell of the strip of the summary. `coin` puts the coin sprite before the value. */
export interface RoomStat {
  readonly label: string;
  readonly value: string;
  readonly coin: boolean;
  /** A short line under the value. */
  readonly hint?: string;
  /** The value goes over what the bank can pay: the cell adds a badge that says so. */
  readonly over?: boolean;
}

/** A fact under the strip, or a rule of the game: a title and its value. */
export interface RoomDetailFact {
  readonly label: string;
  readonly value: string;
  /** A short line under the value. */
  readonly note?: string;
}

export interface RoomRuleGroup {
  readonly title: string;
  readonly facts: RoomDetailFact[];
}

/** What one round can pay against the budget of the bank, the figure tpi-market checks to publish. */
export interface BankCoverage {
  readonly need: number;
  readonly budget: number;
}

/** A bet type of the roulette in the table of the detail, or the separator of its group. */
export interface RouletteBetRow {
  readonly id: string;
  /** The name of the group on a separator row; null on a bet type. */
  readonly group: string | null;
  readonly name: string | null;
  readonly payout: string | null;
  readonly cap: string | null;
  /** The room does not offer this type. */
  readonly off: boolean;
  readonly [key: string]: string | boolean | null;
}

/** The three groups the roulette pays alike, as the detail and the editor show them. */
const BET_GROUPS: readonly (readonly [string, readonly RouletteBetType[]])[] = [
  ['straight', ['STRAIGHT']],
  ['simple', ['RED', 'BLACK', 'EVEN', 'ODD', 'LOW', 'HIGH']],
  ['dozens', ['DOZEN', 'COLUMN']],
];

/** The config comes from another service: a room may arrive without it. */
export const hasConfig = (room: CasinoRoom): boolean => !!(room.config as unknown);

const t = (i18n: I18nPort, key: string, params?: Record<string, string | number>): string =>
  i18n.t(`casino.${key}`, params);

/**
 * What one round of the room can pay against the budget of the bank, as tpi-market checks it before
 * publishing (`requireBankCovers`); `null` for the truco, where the bank does not play, or without
 * a bank.
 */
export function bankCoverage(room: CasinoRoom, bank: CasinoBank | undefined): BankCoverage | null {
  if (!bank || room.game === 'TRUCO' || !hasConfig(room)) return null;
  const need = maxRoundPayout(roomFormFrom(room));
  return need === null ? null : { need, budget: bank.bankBudget };
}

/** The coverage when the round costs more than the budget: publishing would be refused. */
export const isOverBudget = (coverage: BankCoverage | null): boolean =>
  !!coverage && coverage.need > coverage.budget;

/**
 * The four figures of the summary. A game against the bank shows what a student brings, bets and
 * takes away, and for the staff what one round can cost the bank; the truco shows its match.
 */
export function roomStats(
  room: CasinoRoom,
  i18n: I18nPort,
  coverage: BankCoverage | null,
): RoomStat[] {
  if (!hasConfig(room)) return [];
  const num = (value: number): string => plainNumber(i18n, value);
  if (room.game === 'TRUCO') {
    const config = room.config;
    return [
      { label: t(i18n, 'config.stake'), value: coinAmount(i18n, config.stake), coin: true },
      {
        label: t(i18n, 'detail.commission'),
        value: t(i18n, 'value.percent', { n: config.commissionPercent }),
        coin: false,
        hint: t(i18n, 'detail.commissionHint'),
      },
      {
        label: t(i18n, 'config.mode'),
        value: t(i18n, `mode.${enumKey(config.mode)}`),
        coin: false,
      },
      {
        label: t(i18n, 'detail.match'),
        value: t(i18n, config.withFlor ? 'detail.matchWithFlor' : 'detail.matchWithoutFlor', {
          n: config.points,
        }),
        coin: false,
      },
    ];
  }
  const config = room.config;
  const roulette = room.game === 'ROULETTE';
  const maxBet = room.game === 'ROULETTE' ? room.config.maxBetPerSpin : room.config.maxBet;
  const stats: RoomStat[] = [
    {
      label: t(i18n, 'config.buyIn'),
      value: t(i18n, 'detail.coinRange', { min: num(config.minBuyIn), max: num(config.maxBuyIn) }),
      coin: true,
    },
    {
      label: t(i18n, roulette ? 'config.betPerSpin' : 'config.bet'),
      value: t(i18n, 'value.chipRange', { min: num(config.minBet), max: num(maxBet) }),
      coin: false,
    },
    { label: t(i18n, 'detail.maxCashOut'), value: coinAmount(i18n, config.maxCashOut), coin: true },
  ];
  if (coverage) {
    stats.push({
      label: t(i18n, roulette ? 'detail.maxPayoutSpin' : 'detail.maxPayoutRound'),
      value: coinAmount(i18n, coverage.need),
      coin: true,
      hint: t(i18n, 'detail.ofBudget', {
        percent: coverage.budget > 0 ? Math.round((coverage.need / coverage.budget) * 100) : 100,
      }),
      over: isOverBudget(coverage),
    });
  } else if (room.game === 'ROULETTE') {
    stats.push({
      label: t(i18n, 'detail.betTypes'),
      value: t(i18n, 'detail.betTypesCount', {
        n: Object.keys(room.config.payoutByType ?? {}).length,
        total: ROULETTE_BET_TYPES.length,
      }),
      coin: false,
    });
  } else {
    stats.push({
      label: t(i18n, 'config.blackjackPayout'),
      value: t(i18n, `payout.${enumKey(room.config.blackjackPayout)}`),
      coin: false,
    });
  }
  return stats;
}

/** When and how often the room can be played, and how long it waits: the facts under the strip. */
export function roomFacts(room: CasinoRoom, i18n: I18nPort, staff: boolean): RoomDetailFact[] {
  const schedule: RoomDetailFact =
    room.opensAt && room.closesAt
      ? {
          label: t(i18n, 'config.schedule'),
          value: t(i18n, 'value.schedule', {
            from: room.opensAt.slice(0, 5),
            to: room.closesAt.slice(0, 5),
          }),
          note: t(i18n, 'detail.argentineTime'),
        }
      : { label: t(i18n, 'config.schedule'), value: t(i18n, 'value.allDay') };
  const sessionsValue = (): string => {
    if (room.sessionsPerDay == null) return t(i18n, 'value.noLimit');
    const one = room.sessionsPerDay === 1;
    const key = staff
      ? one
        ? 'detail.sessionsStaffOne'
        : 'detail.sessionsStaffOther'
      : one
        ? 'detail.sessionsStudentOne'
        : 'detail.sessionsStudentOther';
    return t(i18n, key, { n: plainNumber(i18n, room.sessionsPerDay) });
  };
  const facts: RoomDetailFact[] = [
    schedule,
    {
      label: t(i18n, 'detail.sessionsPerDay'),
      value: sessionsValue(),
    },
    {
      label: t(i18n, 'config.idleTimeout'),
      value:
        room.idleTimeoutSeconds == null
          ? t(i18n, 'value.noLimit')
          : durationText(i18n, room.idleTimeoutSeconds),
      // During a match the truco waits by its disconnect tolerance instead.
      note: room.game === 'TRUCO' ? t(i18n, 'detail.idleTruco') : undefined,
    },
  ];
  // The roulette has no turns.
  if (room.game !== 'ROULETTE' && room.turnTimeoutSeconds != null) {
    facts.push({
      label: t(i18n, 'config.turnTimeout'),
      value: durationText(i18n, room.turnTimeoutSeconds),
    });
  }
  if (room.game === 'TRUCO' && staff) {
    facts.push({ label: t(i18n, 'detail.bank'), value: t(i18n, 'detail.trucoBank') });
  }
  return facts;
}

/** The rules of a blackjack or truco room, one card per group; none for the roulette. */
export function roomRuleGroups(room: CasinoRoom, i18n: I18nPort): RoomRuleGroup[] {
  if (!hasConfig(room)) return [];
  const yesNo = (value: boolean): string => t(i18n, value ? 'value.yes' : 'value.no');
  const fact = (key: string, value: string): RoomDetailFact => ({ label: t(i18n, key), value });
  const turn: RoomDetailFact[] =
    room.turnTimeoutSeconds == null
      ? []
      : [fact('detail.perTurn', durationText(i18n, room.turnTimeoutSeconds))];
  switch (room.game) {
    case 'ROULETTE':
      return [];
    case 'BLACKJACK': {
      const config = room.config;
      return [
        {
          title: t(i18n, 'groups.table'),
          facts: [
            fact(
              'config.seats',
              t(i18n, config.seats === 1 ? 'detail.seatsOne' : 'detail.seatsOther', {
                n: plainNumber(i18n, config.seats),
              }),
            ),
            fact(
              'config.decks',
              t(i18n, config.decks === 1 ? 'detail.decksOne' : 'detail.decksOther', {
                n: plainNumber(i18n, config.decks),
              }),
            ),
            fact('config.blackjackPayout', t(i18n, `payout.${enumKey(config.blackjackPayout)}`)),
          ],
        },
        {
          title: t(i18n, 'detail.plays'),
          facts: [
            fact('config.allowDouble', yesNo(config.allowDouble)),
            fact('config.allowSplit', yesNo(config.allowSplit)),
            fact('config.allowInsurance', yesNo(config.allowInsurance)),
            fact('config.dealerHitsSoft17', yesNo(config.dealerHitsSoft_17)),
          ],
        },
        {
          title: t(i18n, 'groups.times'),
          facts: [fact('detail.toBet', durationText(i18n, config.bettingWindowSeconds)), ...turn],
        },
      ];
    }
    case 'TRUCO': {
      const config = room.config;
      return [
        {
          title: t(i18n, 'groups.match'),
          facts: [
            fact('config.mode', t(i18n, `mode.${enumKey(config.mode)}`)),
            fact('config.points', t(i18n, 'value.points', { n: config.points })),
            fact(
              'detail.flor',
              t(i18n, config.withFlor ? 'detail.withFlor' : 'detail.withoutFlor'),
            ),
          ],
        },
        {
          title: t(i18n, 'groups.waits'),
          facts: [
            fact('config.waitSeconds', durationText(i18n, config.waitSeconds)),
            fact(
              'config.disconnectTolerance',
              durationText(i18n, config.disconnectToleranceSeconds),
            ),
            ...turn,
          ],
        },
      ];
    }
  }
}

/** The bet types of a roulette room by group, with what each pays and its cap per spin. */
export function rouletteBetRows(room: CasinoRoom, i18n: I18nPort): RouletteBetRow[] {
  if (room.game !== 'ROULETTE' || !hasConfig(room)) return [];
  const payouts: Partial<Record<RouletteBetType, number>> = room.config.payoutByType ?? {};
  const caps: Partial<Record<RouletteBetType, number>> = room.config.maxBetByType ?? {};
  return BET_GROUPS.flatMap(([group, types]): RouletteBetRow[] => [
    {
      id: `group-${group}`,
      group: t(i18n, `detail.betGroup.${group}`),
      name: null,
      payout: null,
      cap: null,
      off: false,
    },
    ...types.map((type): RouletteBetRow => {
      const name = t(i18n, `betType.${enumKey(type)}`);
      const payout = payouts[type];
      if (payout === undefined) {
        return {
          id: type,
          group: null,
          name,
          payout: t(i18n, 'detail.notOffered'),
          cap: '—',
          off: true,
        };
      }
      const cap = caps[type];
      return {
        id: type,
        group: null,
        off: false,
        name,
        payout: t(i18n, 'detail.payout', { n: payout }),
        cap: cap === undefined ? t(i18n, 'detail.noCap') : unitAmount(i18n, 'chip', cap),
      };
    }),
  ]);
}
