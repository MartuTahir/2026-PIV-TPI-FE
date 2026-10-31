import { describe, expect, it } from 'vitest';

import { ChestPrizeResponse } from './chest.models';
import { chestPrizeIcons } from './chest-prize-icons';

const prize = (position: number, extra: Partial<ChestPrizeResponse> = {}): ChestPrizeResponse =>
  ({
    prizeId: position,
    position,
    name: `P${position}`,
    itemType: 'SHIELD',
    ...extra,
  }) as ChestPrizeResponse;

describe('chestPrizeIcons', () => {
  it('keeps the prize order and the stored icon of each offer', () => {
    const { icons, hidden } = chestPrizeIcons([
      prize(2, { itemType: 'LIFE', iconShape: 2, iconVariant: 'emerald' }),
      prize(1),
    ]);
    expect(icons.map(i => i.name)).toEqual(['P1', 'P2']);
    expect(icons[1]).toMatchObject({ kind: 'heart', icon: { shape: 2, variant: 'emerald' } });
    expect(hidden).toBe(0);
  });

  it('counts the prizes beyond the limit', () => {
    const { icons, hidden } = chestPrizeIcons(
      [1, 2, 3, 4].map(p => prize(p)),
      3,
    );
    expect(icons).toHaveLength(3);
    expect(hidden).toBe(1);
  });
});
