import { ItemIconVariant } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../core/i18n';
import { chestIconOf } from './chest-icon';
import {
  ChestLimitPeriod,
  ChestRarity,
  ChestRarityWeights,
  ChestRequest,
  ChestResponse,
  DEFAULT_CHEST_RARITY_WEIGHTS,
} from './chest.models';
import { MAX_CHEST_PURCHASE_LIMIT } from './market-input-limits';

/**
 * Technical and PRD constraints for course chest fields (US-12002, US-14145, DEC-032).
 */
export const MAX_CHEST_NAME_LENGTH = 50;
export const MAX_CHEST_DESCRIPTION_LENGTH = 500;
export const MIN_CHEST_PRICE = 1;
export const MAX_CHEST_PRICE = 999999;

/**
 * The four sequential steps of the chest editor wizard (US-14145).
 */
export const CHEST_EDITOR_STEPS = ['data', 'prizes', 'rarities', 'review'] as const;
export type ChestEditorStep = (typeof CHEST_EDITOR_STEPS)[number];

/**
 * Representation of one prize entry in the editor state.
 */
export interface ChestEditorPrize {
  readonly id: number;
  readonly sourceOfferId: number | null;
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
      sourceOfferId: prize.sourceOfferId,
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
    prizes: form.prizes
      .filter(p => p.sourceOfferId != null)
      .map(p => ({
        sourceOfferId: p.sourceOfferId!,
        rarity: p.rarity,
      })),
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
 * Compares two form values to determine if any user changes exist.
 */
export function isChestEditorDirty(
  current: ChestEditorFormValue,
  pristine: ChestEditorFormValue,
): boolean {
  return JSON.stringify(current) !== JSON.stringify(pristine);
}
