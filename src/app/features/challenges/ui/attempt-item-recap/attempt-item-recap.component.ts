import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { GenericItemIcon, GenericTitle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

/** One challenge item, with its authoritative consumption and remaining-charge state. */
export interface AttemptItemRecapItem {
  id: string;
  effect: string;
  kind: 'shield' | 'xp-boost' | 'coins-boost' | 'chest';
  used: boolean;
  /** Accounting had not settled the attempt yet: whether the item was spent is still unknown. */
  pending: boolean;
  remainingUses: number | null;
  maxCharges: number | null;
  bonusXp: number | null;
}

/** Shared result interstitial for consumed and retained challenge items. */
@Component({
  selector: 'app-attempt-item-recap',
  imports: [GenericItemIcon, GenericTitle, TPipe],
  templateUrl: './attempt-item-recap.component.html',
  styleUrl: './attempt-item-recap.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttemptItemRecapComponent {
  readonly items = input.required<readonly AttemptItemRecapItem[]>();
  readonly showHeading = input(true);

  itemNameKey(effect: string): string {
    return Object.hasOwn(ITEM_ICON_KINDS, effect)
      ? `challengeItemRecap.itemNames.${effect}`
      : 'challengeItemRecap.itemUsed';
  }

  itemStatusKey(effect: string, used: boolean): string {
    if (!Object.hasOwn(ITEM_ICON_KINDS, effect)) {
      return used ? 'challengeItemRecap.itemUsed' : 'challengeItemRecap.itemKept';
    }
    return `challengeItemRecap.itemStatus.${effect}.${used ? 'used' : 'kept'}`;
  }
}

const ITEM_ICON_KINDS: Readonly<Record<string, AttemptItemRecapItem['kind']>> = {
  ABSORB_FAILURE: 'shield',
  BOOST_XP: 'xp-boost',
  BOOST_COINS: 'coins-boost',
};
