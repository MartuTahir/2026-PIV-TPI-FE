import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import {
  GenericAvatar,
  GenericBadge,
  GenericCard,
  GenericCoinCounter,
  GenericIcon,
} from '@2026-p4-fe/ui';

import { UserInventory } from '../../data-access/inventory.models';

const numberFormat = new Intl.NumberFormat('es-AR');

/** Horizontal card with the student's general data: identity, coins and total XP. Lives are per course. */
@Component({
  selector: 'app-user-inventory-summary',
  imports: [GenericAvatar, GenericBadge, GenericCard, GenericCoinCounter, GenericIcon],
  templateUrl: './user-inventory-summary.component.html',
  styleUrl: './user-inventory-summary.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserInventorySummaryComponent {
  readonly user = input.required<UserInventory>();

  readonly formattedXp = computed(() => numberFormat.format(this.user().totalXp));
}
