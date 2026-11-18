import { describe, expect, it } from 'vitest';

import {
  ChestEditorFormValue,
  ChestEditorPrize,
  chestEditorFormFromResponse,
  chestEditorFormToRequest,
  chestPrizeValues,
  emptyChestEditorForm,
  hasCustomChestRarities,
  moveChestEditorPrize,
  resetAllChestPrizeRarities,
  resuggestChestRarities,
  validateChestPrizesStep,
} from './chest-editor-form';
import { ChestPrizeResponse, ChestResponse } from './chest.models';

/** XP prizes in the step editor state (DEC-031, DEC-033). */
describe('chest-editor-form: XP prizes', () => {
  const form = (overrides: Partial<ChestEditorFormValue> = {}): ChestEditorFormValue => ({
    ...emptyChestEditorForm(),
    name: 'Cofre',
    coinPrice: '100',
    ...overrides,
  });
  const xp = (
    id: number,
    xpAmount: number,
    rarity: ChestEditorPrize['rarity'],
  ): ChestEditorPrize => ({
    id,
    kind: 'XP',
    sourceOfferId: null,
    xpAmount,
    rarity,
    suggestedRarity: null,
    isCustomRarity: true,
  });

  describe('a saved chest', () => {
    const xpPrize: ChestPrizeResponse = {
      prizeId: 9,
      rewardKind: 'XP',
      position: 0,
      rarity: 'RARE',
      suggestedRarity: null,
      probability: 100,
      sourceOfferId: null as unknown as number,
      itemValue: null,
      xpAmount: 1500,
      coinAmount: null,
      itemType: null,
      name: '1.500 XP',
    };
    const item: ChestPrizeResponse = {
      prizeId: 10,
      rewardKind: 'ITEM',
      position: 1,
      rarity: 'COMMON',
      suggestedRarity: 'COMMON',
      probability: 0,
      sourceOfferId: 7,
      itemValue: 40,
      itemType: 'SHIELD',
      name: 'Escudo',
    };
    const chest: ChestResponse = {
      chestId: 1,
      courseId: 'course-1',
      name: 'Cofre',
      coinPrice: 100,
      status: 'DRAFT',
      showProbabilities: true,
      rarityWeights: { common: 60, rare: 25, epic: 12, legendary: 3 },
      prizes: [xpPrize, item],
      warnings: [],
      createdAt: '',
      updatedAt: '',
      version: 3,
    };

    it('loads an XP prize as one, with its amount, no offer and no suggestion', () => {
      const value = chestEditorFormFromResponse(chest);

      expect(value.prizes[0]).toEqual({
        id: 1,
        kind: 'XP',
        sourceOfferId: null,
        xpAmount: 1500,
        rarity: 'RARE',
        suggestedRarity: null,
        isCustomRarity: true,
      });
    });

    it('sends the XP prize back on save instead of dropping it as an item without an offer', () => {
      const value = chestEditorFormFromResponse(chest);

      expect(chestEditorFormToRequest(value, 3).prizes).toEqual([
        { rewardKind: 'XP', xpAmount: 1500, rarity: 'RARE' },
        { rewardKind: 'ITEM', sourceOfferId: 7, rarity: 'COMMON' },
      ]);
    });

    it('does not key an XP prize by an offer when valuing the offers', () => {
      expect([...chestPrizeValues([xpPrize, item], [{ id: 5, coinPrice: 40 }]).entries()]).toEqual([
        [5, 40],
        [7, 40],
      ]);
    });
  });

  it('keeps an XP prize where the professor put it when the price changes', () => {
    const value = form({ prizes: [xp(1, 300, 'LEGENDARY')] });

    expect(resuggestChestRarities({ ...value, coinPrice: '5' }, new Map())).toEqual({
      ...value,
      coinPrice: '5',
    });
  });

  it('moves an XP prize to any rarity as a custom one', () => {
    const value = form({ prizes: [xp(1, 300, 'COMMON')] });

    expect(moveChestEditorPrize(value, 1, 'EPIC').prizes[0]).toMatchObject({
      rarity: 'EPIC',
      isCustomRarity: true,
    });
  });

  it('does not count an XP prize as out of its suggestion, so resetting leaves it alone', () => {
    const value = form({ prizes: [xp(1, 300, 'EPIC')] });

    expect(hasCustomChestRarities(value)).toBe(false);
    expect(resetAllChestPrizeRarities(value)).toBe(value);
  });

  it('counts a chest with only XP prizes as one with prizes', () => {
    expect(validateChestPrizesStep(form({ prizes: [xp(1, 10, 'COMMON')] }))).toEqual({});
  });
});
