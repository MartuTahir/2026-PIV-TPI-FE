import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { GenericButton, GenericCard } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { ProfileDetails } from '../../data-access/profile-details.models';
import {
  ProfileActivityViewComponent,
  hasAccessActivity,
} from '../profile-activity-view/profile-activity-view.component';

/** Last and first access of the account, with a link to the full access history. */
@Component({
  selector: 'app-profile-activity-card',
  imports: [GenericButton, GenericCard, TPipe, ProfileActivityViewComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './profile-activity-card.component.html',
  styleUrl: './profile-activity-card.component.css',
})
export class ProfileActivityCardComponent {
  readonly details = input.required<ProfileDetails>();
  /** Shows the "view access history" button. The page turns it off while the history is hidden. */
  readonly historyEnabled = input(true);

  readonly historyRequested = output<void>();

  /** The card has nothing to say until the user has signed in at least once. */
  protected readonly hasActivity = computed(() => hasAccessActivity(this.details()));
}
