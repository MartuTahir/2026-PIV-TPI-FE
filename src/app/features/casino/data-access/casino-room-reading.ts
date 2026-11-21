import { I18nPort } from '../../../core/i18n';
import { plainNumber, unitAmount } from './casino-room-display';
import { RoomFormValue, trucoSplit, whole } from './casino-room-form';

/** Perspective of the plain-language summary: third person for staff, second person (voseo) for students. */
export type RoomReadingPerspective = 'staff' | 'student';

/**
 * The numbers of a room in plain words: what a student brings, bets and takes away, or, in the
 * truco, what a match moves for each player and for the bank. Empty while a number it needs is not
 * a whole number yet. The editor shows it under its preview and the detail in its summary.
 */
export function roomReading(
  form: RoomFormValue,
  i18n: I18nPort,
  perspective: RoomReadingPerspective = 'staff',
): string[] {
  const num = (value: number): string => plainNumber(i18n, value);
  const group = perspective === 'student' ? 'readingStudent' : 'reading';
  if (form.game === 'TRUCO') {
    const split = trucoSplit(form);
    if (!split) return [];
    return [
      i18n.t(`casino.form.${group}.truco`, {
        stake: unitAmount(i18n, 'coin', split.stake),
        each: unitAmount(i18n, 'coin', split.eachWinner),
      }),
      split.bank
        ? i18n.t('casino.form.reading.trucoBank', { coins: unitAmount(i18n, 'coin', split.bank) })
        : i18n.t('casino.form.reading.trucoNoBank'),
    ];
  }
  const maxBet = whole(form.game === 'ROULETTE' ? form.maxBetPerSpin : form.maxBet);
  const numbers = [form.minBuyIn, form.maxBuyIn, form.minBet, form.maxCashOut].map(whole);
  if ([...numbers, maxBet].some(Number.isNaN)) return [];
  const [minBuyIn, maxBuyIn, minBet, maxCashOut] = numbers;
  return [
    i18n.t(`casino.form.${group}.banked`, {
      buyIn: i18n.t('casino.form.reading.buyInRange', { min: num(minBuyIn), max: num(maxBuyIn) }),
      bet: i18n.t('casino.form.reading.betRange', { min: num(minBet), max: num(maxBet) }),
      per: i18n.t(`casino.form.reading.${form.game === 'ROULETTE' ? 'perSpin' : 'perRound'}`),
    }),
    i18n.t(`casino.form.${group}.cashOut`, { chips: unitAmount(i18n, 'chip', maxCashOut) }),
  ];
}
