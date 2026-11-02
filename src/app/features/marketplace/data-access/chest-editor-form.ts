import { ItemIconVariant } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../core/i18n';
import { chestIconOf } from './chest-icon';
import {
  ChestLimitPeriod,
  ChestPrizeRequest,
  ChestPrizeResponse,
  ChestRarity,
  ChestRarityWeights,
  ChestRequest,
  ChestResponse,
  DEFAULT_CHEST_RARITY_WEIGHTS,
  isCoinsPrize,
  suggestRarity,
} from './chest.models';
import { MAX_CHEST_COIN_PRIZE, MAX_CHEST_PURCHASE_LIMIT } from './market-input-limits';

/**
 * Technical and PRD constraints for course chest fields (US-12002, US-14145, DEC-032).
 */
export const MAX_CHEST_NAME_LENGTH = 50;
export const MAX_CHEST_DESCRIPTION_LENGTH = 500;
export const MIN_CHEST_PRICE = 1;
export const MAX_CHEST_PRICE = 999999;
/** tpi-market `ChestLimits.MAX_PRIZES` (`@Size(max = 100)` on the request prizes). */
export const MAX_CHEST_PRIZES = 100;

/**
 * The four sequential steps of the chest editor wizard (US-14145).
 */
export const CHEST_EDITOR_STEPS = ['data', 'prizes', 'rarities', 'review'] as const;
export type ChestEditorStep = (typeof CHEST_EDITOR_STEPS)[number];

/**
 * Representation of one prize entry in the editor state. An `ITEM` prize names its offer; a
 * `COINS` prize carries `coinAmount` and no offer (DEC-035 H6).
 */
export interface ChestEditorPrize {
  readonly id: number;
  /** `ITEM` when omitted. */
  readonly kind?: 'ITEM' | 'COINS';
  readonly sourceOfferId: number | null;
  /** Coins a `COINS` prize gives. */
  readonly coinAmount?: number | null;
  readonly rarity: ChestRarity;
  readonly suggestedRarity?: ChestRarity | null;
  readonly isCustomRarity?: boolean;
}

/**
 * Unified editor form state holding all fields across the 4 steps (US-14145).
 */
export interface ChestEditorFormValue {
  readonly name: string;
  readonly description: string;
  readonly coinPrice: string;
  readonly showProbabilities: boolean;
  readonly limitEnabled: boolean;
  readonly limitMax: string;
  readonly limitPeriod: ChestLimitPeriod;
  readonly iconShape: number;
  readonly iconVariant: ItemIconVariant;
  readonly rarityWeights: ChestRarityWeights;
  readonly prizes: readonly ChestEditorPrize[];
}

/**
 * Validation errors for the "data" step.
 */
export interface ChestDataStepErrors {
  readonly name?: string;
  readonly coinPrice?: string;
  readonly description?: string;
  readonly limitMax?: string;
}

/**
 * Validation errors for the "prizes" step.
 */
export interface ChestPrizesStepErrors {
  readonly prizes?: string;
}

/**
 * Coin value each prize offer is judged by, by offer id: what its rarity is suggested from
 * (DEC-031). Built with {@link chestPrizeValues}.
 */
export type ChestPrizeValues = ReadonlyMap<number, number>;

/**
 * Returns a blank chest editor form value with defaults (DEC-032).
 */
export function emptyChestEditorForm(): ChestEditorFormValue {
  return {
    name: '',
    description: '',
    coinPrice: '',
    showProbabilities: true,
    limitEnabled: false,
    limitMax: '',
    limitPeriod: 'DAY',
    iconShape: 1,
    iconVariant: 'default',
    rarityWeights: { ...DEFAULT_CHEST_RARITY_WEIGHTS },
    prizes: [],
  };
}

/**
 * Seeds the editor form from an existing ChestResponse when editing.
 */
export function chestEditorFormFromResponse(chest: ChestResponse): ChestEditorFormValue {
  const icon = chestIconOf(chest);
  return {
    name: chest.name,
    description: chest.description ?? '',
    coinPrice: String(chest.coinPrice),
    showProbabilities: chest.showProbabilities,
    limitEnabled: chest.purchaseLimit != null,
    limitMax: chest.purchaseLimit ? String(chest.purchaseLimit.maxPerStudent) : '',
    limitPeriod: chest.purchaseLimit?.period ?? 'DAY',
    iconShape: icon.shape,
    iconVariant: icon.variant,
    rarityWeights: { ...chest.rarityWeights },
    prizes: chest.prizes.map((prize, index) => ({
      id: index + 1,
      ...(isCoinsPrize(prize)
        ? { kind: 'COINS' as const, sourceOfferId: null, coinAmount: prize.coinAmount ?? null }
        : { kind: 'ITEM' as const, sourceOfferId: prize.sourceOfferId }),
      rarity: prize.rarity,
      suggestedRarity: prize.suggestedRarity,
      isCustomRarity: prize.rarity !== prize.suggestedRarity,
    })),
  };
}

/**
 * Serializes the editor state into a backend ChestRequest payload.
 */
export function chestEditorFormToRequest(
  form: ChestEditorFormValue,
  version?: number,
): ChestRequest {
  const parsedPrice = Number(form.coinPrice.trim());
  const purchaseLimit = form.limitEnabled
    ? {
        maxPerStudent: Number(form.limitMax.trim()),
        period: form.limitPeriod,
      }
    : undefined;

  return {
    name: form.name.trim(),
    description: form.description.trim() || undefined,
    coinPrice: parsedPrice,
    showProbabilities: form.showProbabilities,
    purchaseLimit,
    iconShape: form.iconShape,
    iconVariant: form.iconVariant,
    rarityWeights: { ...form.rarityWeights },
    // An item prize without an offer is left out; a coins prize carries its amount and no offer.
    prizes: form.prizes
      .filter(p => isChestEditorCoinsPrize(p) || p.sourceOfferId != null)
      .map((p): ChestPrizeRequest =>
        isChestEditorCoinsPrize(p)
          ? { rewardKind: 'COINS', coinAmount: p.coinAmount ?? undefined, rarity: p.rarity }
          : { rewardKind: 'ITEM', sourceOfferId: p.sourceOfferId!, rarity: p.rarity },
      ),
    ...(version !== undefined ? { version } : {}),
  };
}

/**
 * Validates the "data" step fields according to backend constraints and i18n messages.
 */
export function validateChestDataStep(
  form: ChestEditorFormValue,
  i18n?: I18nPort | null,
): ChestDataStepErrors {
  const errors: Record<string, string> = {};
  const t = (key: string, params?: Record<string, string | number>): string =>
    i18n ? i18n.t(key, params) : key;

  // Name validation
  const trimmedName = form.name.trim();
  if (!trimmedName) {
    errors['name'] = t('marketplace.chests.editor.errors.nameRequired');
  } else if (form.name.length > MAX_CHEST_NAME_LENGTH) {
    errors['name'] = t('marketplace.chests.editor.errors.nameTooLong', {
      max: MAX_CHEST_NAME_LENGTH,
    });
  }

  // Price validation
  const rawPrice = form.coinPrice.trim();
  if (!rawPrice) {
    errors['coinPrice'] = t('marketplace.chests.editor.errors.priceRequired');
  } else {
    const numPrice = Number(rawPrice);
    if (
      !/^[0-9]+$/.test(rawPrice) ||
      !Number.isInteger(numPrice) ||
      numPrice < MIN_CHEST_PRICE ||
      numPrice > MAX_CHEST_PRICE
    ) {
      errors['coinPrice'] = t('marketplace.chests.editor.errors.priceRange');
    }
  }

  // Description validation
  if (form.description.length > MAX_CHEST_DESCRIPTION_LENGTH) {
    errors['description'] = t('marketplace.chests.editor.errors.descriptionTooLong', {
      max: MAX_CHEST_DESCRIPTION_LENGTH,
    });
  }

  // Purchase limit validation
  if (form.limitEnabled) {
    const rawLimit = form.limitMax.trim();
    const numLimit = Number(rawLimit);
    if (
      !rawLimit ||
      !/^[0-9]+$/.test(rawLimit) ||
      !Number.isInteger(numLimit) ||
      numLimit <= 0 ||
      numLimit > MAX_CHEST_PURCHASE_LIMIT
    ) {
      errors['limitMax'] = t('marketplace.chests.manage.form.limitMaxError');
    }
  }

  return errors;
}

/**
 * Returns whether all fields in the "data" step are valid.
 */
export function isChestDataStepValid(form: ChestEditorFormValue): boolean {
  return Object.keys(validateChestDataStep(form)).length === 0;
}

/**
 * Value of each prize offer, by offer id. A prize of the saved chest is worth its frozen copy
 * (`itemValue`), not the offer as it is today: tpi-market keeps the copy of every saved prize whose
 * offer is sent again (`ChestPrizeMerger`, DEC-032). Any other offer is worth its current price.
 * @param savedPrizes prizes of the chest being edited; empty when creating
 * @param offers course offers the professor can pick from
 * @returns the value of each offer id
 */
export function chestPrizeValues(
  savedPrizes: readonly (Pick<ChestPrizeResponse, 'sourceOfferId' | 'itemValue'> &
    Partial<Pick<ChestPrizeResponse, 'rewardKind'>>)[],
  offers: readonly { readonly id: number; readonly coinPrice: number }[],
): ChestPrizeValues {
  const values = new Map<number, number>();
  for (const offer of offers) values.set(offer.id, offer.coinPrice);
  // Coins prizes have no offer, so they are not keyed here.
  for (const prize of savedPrizes) {
    if (!isCoinsPrize(prize)) values.set(prize.sourceOfferId, prize.itemValue);
  }
  return values;
}

/** Whether an editor prize is a coins prize (DEC-035 H6). */
export function isChestEditorCoinsPrize(prize: Pick<ChestEditorPrize, 'kind'>): boolean {
  return prize.kind === 'COINS';
}

/**
 * Coins a typed amount stands for, when it is a whole number from 1 to `MAX_CHEST_COIN_PRIZE`
 * (tpi-market `ChestLimits.MAX_COIN_PRIZE`), or `null` otherwise.
 * @param raw what the professor typed
 * @returns the amount, or `null` when it is not a valid one
 */
export function parseChestCoinAmount(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^[0-9]+$/.test(trimmed)) return null;
  const amount = Number(trimmed);
  return amount >= 1 && amount <= MAX_CHEST_COIN_PRIZE ? amount : null;
}

/** The chest price when it is a valid one, or `null` while the professor is typing it. */
function validChestPrice(form: ChestEditorFormValue): number | null {
  const raw = form.coinPrice.trim();
  if (!/^[0-9]+$/.test(raw)) return null;
  const price = Number(raw);
  return price >= MIN_CHEST_PRICE && price <= MAX_CHEST_PRICE ? price : null;
}

/**
 * Adds a prize of the given offer, at the end, in the rarity its value suggests for the current
 * price (DEC-031). An offer already in the chest, or a chest that already has
 * {@link MAX_CHEST_PRIZES}, leaves the form as it is.
 * @param form the editor state
 * @param offerId the offer to add
 * @param values value of each offer, from {@link chestPrizeValues}
 * @returns the new editor state
 */
export function addChestEditorPrize(
  form: ChestEditorFormValue,
  offerId: number,
  values: ChestPrizeValues,
): ChestEditorFormValue {
  if (form.prizes.length >= MAX_CHEST_PRIZES) return form;
  if (form.prizes.some(prize => prize.sourceOfferId === offerId)) return form;
  const price = validChestPrice(form);
  const value = values.get(offerId);
  const suggested = price != null && value != null ? suggestRarity(value, price) : null;
  const id = form.prizes.reduce((max, prize) => Math.max(max, prize.id), 0) + 1;
  return {
    ...form,
    prizes: [
      ...form.prizes,
      {
        id,
        sourceOfferId: offerId,
        rarity: suggested ?? 'COMMON',
        suggestedRarity: suggested,
        isCustomRarity: false,
      },
    ],
  };
}

/**
 * Adds a coins prize, at the end, in the rarity its amount suggests for the current price, as an
 * offer of that price would (DEC-031, DEC-035 H6). Unlike an offer, the same amount can be added
 * more than once. An amount out of range, or a chest that already has {@link MAX_CHEST_PRIZES},
 * leaves the form as it is.
 * @param form the editor state
 * @param amount coins the prize gives, 1 to `MAX_CHEST_COIN_PRIZE`
 * @returns the new editor state
 */
export function addChestEditorCoinsPrize(
  form: ChestEditorFormValue,
  amount: number,
): ChestEditorFormValue {
  if (form.prizes.length >= MAX_CHEST_PRIZES) return form;
  if (parseChestCoinAmount(String(amount)) == null) return form;
  const price = validChestPrice(form);
  const suggested = price != null ? suggestRarity(amount, price) : null;
  const id = form.prizes.reduce((max, prize) => Math.max(max, prize.id), 0) + 1;
  return {
    ...form,
    prizes: [
      ...form.prizes,
      {
        id,
        kind: 'COINS',
        sourceOfferId: null,
        coinAmount: amount,
        rarity: suggested ?? 'COMMON',
        suggestedRarity: suggested,
        isCustomRarity: false,
      },
    ],
  };
}

/**
 * Removes one prize, by its editor id.
 * @param form the editor state
 * @param prizeId editor id of the prize
 * @returns the new editor state
 */
export function removeChestEditorPrize(
  form: ChestEditorFormValue,
  prizeId: number,
): ChestEditorFormValue {
  return { ...form, prizes: form.prizes.filter(prize => prize.id !== prizeId) };
}

/**
 * Removes every prize of an offer. A draft saved before the editor could hold the same offer more
 * than once; taking the offer out of the chest takes all of them.
 * @param form the editor state
 * @param offerId the offer to take out
 * @returns the new editor state
 */
export function removeChestEditorOffer(
  form: ChestEditorFormValue,
  offerId: number,
): ChestEditorFormValue {
  return { ...form, prizes: form.prizes.filter(prize => prize.sourceOfferId !== offerId) };
}

/**
 * Suggests again the rarity of every prize for the current price (DEC-031); a coins prize is judged
 * by its amount. A prize that follows
 * its suggestion moves with it; one whose rarity the professor picked keeps it and only updates
 * the suggestion. While the price is not a valid one, nothing changes.
 * @param form the editor state
 * @param values value of each offer, from {@link chestPrizeValues}
 * @returns the new editor state, or the same one when no prize changed
 */
export function resuggestChestRarities(
  form: ChestEditorFormValue,
  values: ChestPrizeValues,
): ChestEditorFormValue {
  const price = validChestPrice(form);
  if (price == null) return form;
  let changed = false;
  const prizes = form.prizes.map(prize => {
    const value = isChestEditorCoinsPrize(prize)
      ? (prize.coinAmount ?? undefined)
      : prize.sourceOfferId == null
        ? undefined
        : values.get(prize.sourceOfferId);
    if (value == null) return prize;
    const suggested = suggestRarity(value, price);
    const rarity = prize.isCustomRarity ? prize.rarity : suggested;
    if (suggested === prize.suggestedRarity && rarity === prize.rarity) return prize;
    changed = true;
    return { ...prize, rarity, suggestedRarity: suggested };
  });
  return changed ? { ...form, prizes } : form;
}

/**
 * Validates the "prizes" step: at least one prize and at most {@link MAX_CHEST_PRIZES}, and no
 * saved prize that has to be replaced (`savedChestPrizeBlock`, judged by its saved copy).
 * @param form the editor state
 * @param blockedPrizeNames names of the prizes that cannot stay, in their order
 * @param i18n translation port; without it the keys are returned
 * @returns the step errors
 */
export function validateChestPrizesStep(
  form: ChestEditorFormValue,
  blockedPrizeNames: readonly string[] = [],
  i18n?: I18nPort | null,
): ChestPrizesStepErrors {
  const t = (key: string, params?: Record<string, string | number>): string =>
    i18n ? i18n.t(key, params) : key;
  if (form.prizes.length === 0) {
    return { prizes: t('marketplace.chests.editor.errors.prizesRequired') };
  }
  if (form.prizes.length > MAX_CHEST_PRIZES) {
    return {
      prizes: t('marketplace.chests.editor.errors.prizesTooMany', { max: MAX_CHEST_PRIZES }),
    };
  }
  if (blockedPrizeNames.length > 0) {
    return {
      prizes: t('marketplace.chests.editor.errors.prizesBlocked', {
        names: blockedPrizeNames.join(', '),
      }),
    };
  }
  return {};
}

/**
 * Compares two form values to determine if any user changes exist.
 */
export function isChestEditorDirty(
  current: ChestEditorFormValue,
  pristine: ChestEditorFormValue,
): boolean {
  return JSON.stringify(current) !== JSON.stringify(pristine);
}
