import { I18nPort } from '../../../core/i18n';
import { CHEST_RARITIES, ChestRarity, ChestWarning } from './chest.models';

const KEYS = 'marketplace.chests.manage.warningTexts';

/** Prize a warning can point at: its position in the chest and the name the professor sees. */
export interface ChestWarningPrize {
  readonly position: number;
  readonly name: string;
  readonly rarity?: ChestRarity | null;
}

/**
 * Professor-facing text of a chest warning (`ChestWarningCode`), in the active language.
 *
 * The backend `message` is never shown. A warning about one prize names it when its
 * `prizePosition` matches a prize of `prizes`; otherwise it falls back to a text without the
 * name. A code this version does not know gets a generic text.
 * Shared by the chest detail, the chest form and the Review step of the step editor.
 */
export function chestWarningText(
  warning: ChestWarning,
  prizes: readonly ChestWarningPrize[],
  i18n: I18nPort,
): string {
  const code = warning.code;
  switch (code) {
    case 'AVERAGE_RETURN_ABOVE_PRICE':
      return i18n.t(`${KEYS}.${code}.generic`);
    case 'EMPTY_RARITY_WITH_WEIGHT': {
      const rarity = rarityLabel(warning.rarity, i18n);
      return rarity
        ? i18n.t(`${KEYS}.${code}.named`, { rarity })
        : i18n.t(`${KEYS}.${code}.generic`);
    }
    case 'PRIZE_WORTH_MORE_THAN_CHEST':
    case 'LIFE_PRIZE_AT_CAP':
    case 'OFFER_SOLD_OUT': {
      const prize = prizeAt(warning.prizePosition, prizes);
      return prize
        ? i18n.t(`${KEYS}.${code}.named`, { prize: prize.name })
        : i18n.t(`${KEYS}.${code}.generic`);
    }
    case 'PRIZE_CANNOT_BE_DRAWN': {
      const prize = prizeAt(warning.prizePosition, prizes);
      const rarity = rarityLabel(warning.rarity ?? prize?.rarity, i18n);
      return prize && rarity
        ? i18n.t(`${KEYS}.${code}.named`, { prize: prize.name, rarity })
        : i18n.t(`${KEYS}.${code}.generic`);
    }
    default:
      return i18n.t(`${KEYS}.unknown`);
  }
}

/** Number of warnings of a chest with the right plural ("1 aviso", "3 avisos"). */
export function chestWarningCountText(count: number, i18n: I18nPort): string {
  return count === 1 ? i18n.t(`${KEYS}.countOne`) : i18n.t(`${KEYS}.countMany`, { count });
}

/** Prize at `position`, only when it has a name to show. */
function prizeAt(
  position: number | null | undefined,
  prizes: readonly ChestWarningPrize[],
): ChestWarningPrize | undefined {
  if (position == null) {
    return undefined;
  }
  const prize = prizes.find(p => p.position === position);
  return prize && prize.name.trim() !== '' ? prize : undefined;
}

/** Translated rarity name, or null when the rarity is missing or unknown. */
function rarityLabel(rarity: ChestRarity | null | undefined, i18n: I18nPort): string | null {
  return rarity && (CHEST_RARITIES as readonly string[]).includes(rarity)
    ? i18n.t(`marketplace.chests.rarity.${rarity}`)
    : null;
}
