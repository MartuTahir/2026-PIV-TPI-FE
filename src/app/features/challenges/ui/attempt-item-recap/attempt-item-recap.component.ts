import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { GenericIcon, GenericItemIcon, GenericStatusIcon, GenericTitle } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import {
  ITEM_RECAP_KINDS,
  type AttemptItemRecapItem,
} from '../../data-access/node-feedback.service';

/** Shared result interstitial for consumed and retained challenge items. */
@Component({
  selector: 'app-attempt-item-recap',
  imports: [GenericIcon, GenericItemIcon, GenericStatusIcon, GenericTitle, TPipe],
  templateUrl: './attempt-item-recap.component.html',
  styleUrl: './attempt-item-recap.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttemptItemRecapComponent {
  readonly items = input.required<readonly AttemptItemRecapItem[]>();
  readonly showHeading = input(true);

  itemNameKey(effect: string): string {
    return Object.hasOwn(ITEM_RECAP_KINDS, effect)
      ? `challengeItemRecap.itemNames.${effect}`
      : 'challengeItemRecap.itemUsed';
  }

  itemStatusKey(effect: string, used: boolean): string {
    if (!Object.hasOwn(ITEM_RECAP_KINDS, effect)) {
      return used ? 'challengeItemRecap.itemUsed' : 'challengeItemRecap.itemKept';
    }
    return `challengeItemRecap.itemStatus.${effect}.${used ? 'used' : 'kept'}`;
  }
}
