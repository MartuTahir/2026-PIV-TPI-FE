import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import {
  GenericAvatar,
  GenericBadge,
  GenericCard,
  GenericCoinCounter,
  GenericIcon,
} from '@2026-p4-fe/ui';

import { UserAccounting } from '../../data-access/accounting.models';

const numberFormat = new Intl.NumberFormat('es-AR');

/** Horizontal card with the student's general data: identity, coins and total XP. Lives are per course. */
@Component({
  selector: 'app-user-accounting-summary',
  imports: [GenericAvatar, GenericBadge, GenericCard, GenericCoinCounter, GenericIcon],
  templateUrl: './user-accounting-summary.component.html',
  styleUrl: './user-accounting-summary.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserAccountingSummaryComponent {
  readonly user = input.required<UserAccounting>();

  readonly formattedXp = computed(() => numberFormat.format(this.user().totalXp));
}
