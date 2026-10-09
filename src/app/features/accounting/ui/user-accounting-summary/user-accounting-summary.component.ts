import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { GenericAvatar, GenericCard, GenericLevelBadge } from '@2026-p4-fe/ui';

import { UserAccounting } from '../../data-access/accounting.models';

/**
 * Horizontal card with the student's identity. Coins, lives and XP are per
 * course, so they live in each course card.
 */
@Component({
  selector: 'app-user-accounting-summary',
  imports: [GenericAvatar, GenericCard, GenericLevelBadge],
  templateUrl: './user-accounting-summary.component.html',
  styleUrl: './user-accounting-summary.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserAccountingSummaryComponent {
  readonly user = input.required<UserAccounting>();
}
