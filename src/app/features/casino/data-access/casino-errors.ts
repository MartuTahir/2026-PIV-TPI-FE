import { I18nPort } from '../../../core/i18n';
import { httpStatusOf } from '../../../core/models/problem-details.model';
import { extractMarketSlug, marketProblemOf } from '../../marketplace/data-access/market-api-error';
import { RoomFieldKey } from './casino-room-form';

/** Business errors of the casino commands (RFC 9457 `type`) and their key in `casino.errors`. */
const SLUG_KEYS: Record<string, string> = {
  'casino-version-conflict': 'versionConflict',
  'casino-bank-insufficient': 'bankInsufficient',
  'casino-bank-not-configured': 'bankNotConfigured',
  'casino-room-state-conflict': 'stateConflict',
  'casino-room-not-found': 'roomNotFound',
  'casino-game-not-available': 'gameNotAvailable',
  'casino-disabled-for-course': 'disabledForCourse',
};

/** Student-play business error slugs mapped under `casino.play.errors.*`. */
const PLAY_SLUG_KEYS: Record<string, string> = {
  'casino-room-closed': 'roomClosed',
  'casino-session-not-found': 'sessionNotFound',
  'casino-session-not-active': 'sessionNotActive',
  'casino-limit-reached': 'limitReached',
  'casino-bet-out-of-limits': 'betOutOfLimits',
  'casino-table-not-found': 'tableNotFound',
  'casino-not-your-turn': 'notYourTurn',
  'casino-table-state-conflict': 'tableStateConflict',
  'casino-saved-play-name-taken': 'savedPlayNameTaken',
  'casino-saved-play-not-found': 'savedPlayNotFound',
};

/** Wire field of a `validation-error` (without `config.`) and the label the screens give it. */
const FIELD_LABELS: Record<string, string> = {
  name: 'form.name',
  opens_at: 'config.schedule',
  closes_at: 'config.schedule',
  sessions_per_day: 'config.sessionsPerDay',
  turn_timeout_seconds: 'config.turnTimeout',
  idle_timeout_seconds: 'config.idleTimeout',
  min_buy_in: 'config.minBuyIn',
  max_buy_in: 'config.maxBuyIn',
  max_cash_out: 'config.maxCashOut',
  min_bet: 'config.minBet',
  max_bet: 'config.maxBet',
  max_bet_per_spin: 'config.maxBetPerSpin',
  max_bet_by_type: 'groups.betTypes',
  payout_by_type: 'groups.betTypes',
  seats: 'config.seats',
  blackjack_payout: 'config.blackjackPayout',
  decks: 'config.decks',
  betting_window_seconds: 'config.bettingWindow',
  mode: 'config.mode',
  points: 'config.points',
  stake: 'config.stake',
  commission_percent: 'config.commission',
  wait_seconds: 'config.waitSeconds',
  disconnect_tolerance_seconds: 'config.disconnectTolerance',
  bank_budget: 'bank.budget',
  refill_period: 'bank.refill',
  max_net_win_day: 'bank.maxNetWinDay',
  max_net_win_week: 'bank.maxNetWinWeek',
  amount: 'bank.topUpAmount',
};

/** The room changed since it was read: the teacher reloads before saving again. */
export function isVersionConflict(error: unknown): boolean {
  return extractMarketSlug(error) === 'casino-version-conflict';
}

/**
 * Why a casino command failed, in the words of the screen: the business rule by its `type`, the
 * rejected field by its label, or what the status allows. The backend `detail` is never shown.
 */
export function casinoErrorText(i18n: I18nPort, error: unknown): string {
  const slug = extractMarketSlug(error);
  if (slug && SLUG_KEYS[slug]) return i18n.t(`casino.errors.${SLUG_KEYS[slug]}`);
  if (slug && PLAY_SLUG_KEYS[slug]) return i18n.t(`casino.play.errors.${PLAY_SLUG_KEYS[slug]}`);
  const field = marketProblemOf(error)?.errors[0]?.field;
  const label = field && FIELD_LABELS[field.replace(/^config\./, '').split('.')[0]];
  if (label) return i18n.t('casino.errors.invalidField', { field: i18n.t(`casino.${label}`) });
  const status = httpStatusOf(error);
  if (status === 400 || status === 422) return i18n.t('casino.errors.invalid');
  return i18n.t(status === 403 ? 'casino.errors.forbidden' : 'casino.errors.generic');
}

/** Wire field of a room (without `config.`) and the field of the room form that shows it. */
const ROOM_FIELDS: Record<string, RoomFieldKey> = {
  name: 'name',
  opens_at: 'opensAt',
  closes_at: 'closesAt',
  sessions_per_day: 'sessionsPerDay',
  turn_timeout_seconds: 'turnTimeoutSeconds',
  idle_timeout_seconds: 'idleTimeoutSeconds',
  min_buy_in: 'minBuyIn',
  max_buy_in: 'maxBuyIn',
  max_cash_out: 'maxCashOut',
  min_bet: 'minBet',
  max_bet: 'maxBet',
  max_bet_per_spin: 'maxBetPerSpin',
  max_bet_by_type: 'betTypes',
  payout_by_type: 'betTypes',
  seats: 'seats',
  decks: 'decks',
  betting_window_seconds: 'bettingWindowSeconds',
  stake: 'stake',
  commission_percent: 'commissionPercent',
  wait_seconds: 'waitSeconds',
  disconnect_tolerance_seconds: 'disconnectToleranceSeconds',
};

/**
 * The fields of the room form a `validation-error` rejected (`config.min_bet` is `minBet`), in
 * the order the backend gave them. Empty for any other failure.
 */
export function roomFieldErrors(error: unknown): RoomFieldKey[] {
  const fields = (marketProblemOf(error)?.errors ?? [])
    .map(item => ROOM_FIELDS[item.field.replace(/^config\./, '').split(/[.[]/)[0]])
    .filter((field): field is RoomFieldKey => !!field);
  return [...new Set(fields)];
}
