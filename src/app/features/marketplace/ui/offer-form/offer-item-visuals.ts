import { ArcadeTone, GenericIconName } from '@2026-p4-fe/ui';

import { ItemType } from '../../data-access/catalog-manage.models';

/** Icon that represents each item type in the offer form, template picker and preview. */
export const ITEM_ICON: Record<ItemType, GenericIconName> = {
  SHIELD: 'lock',
  BOOST_XP: 'star',
  BOOST_COINS: 'coin',
  LIFE: 'heart',
};

/** Arcade tone of each item type in the offer form, template picker and preview. */
export const ITEM_TONE: Record<ItemType, ArcadeTone> = {
  SHIELD: 'cyan',
  BOOST_XP: 'magenta',
  BOOST_COINS: 'gold',
  LIFE: 'green',
};
