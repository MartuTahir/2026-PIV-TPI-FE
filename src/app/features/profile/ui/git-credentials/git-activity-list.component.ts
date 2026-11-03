import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericPagination,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { LocalDateTimePipe } from '../../../../core/format';
import { I18nPort, TPipe } from '../../../../core/i18n';
import {
  GitCredentialActivity,
  GitCredentialActivityOutcome,
  GitCredentialChangeField,
  gitCredentialActivityActionKey,
  gitCredentialActivityOutcomeKey,
  gitCredentialActivityReasonKey,
} from '../../data-access/git-credentials.models';

const OUTCOME_TONE: Readonly<Record<GitCredentialActivityOutcome, 'success' | 'danger' | 'gold'>> =
  {
    SUCCEEDED: 'success',
    REJECTED: 'danger',
    FAILED: 'gold',
  };

const CHANGE_KEY: Readonly<Record<GitCredentialChangeField, string>> = {
  device_label: 'profile.gitCredentials.activity.changes.device_label',
  group: 'profile.gitCredentials.activity.changes.group',
  access_mode: 'profile.gitCredentials.activity.changes.access_mode',
  name: 'profile.gitCredentials.activity.changes.name',
};

/** Chronological audit list shared by the history tab and the credential detail drawer. */
@Component({
  selector: 'app-git-activity-list',
  imports: [
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericPagination,
    GenericSkeleton,
    LocalDateTimePipe,
    TPipe,
  ],
  templateUrl: './git-activity-list.component.html',
  styleUrl: './git-activity-list.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GitActivityListComponent {
  private readonly i18n = inject(I18nPort);

  readonly activities = input<readonly GitCredentialActivity[]>([]);
  readonly total = input(0);
  readonly page = input(0);
  readonly pageSize = input(10);
  readonly loading = input(false);
  readonly error = input<string | null>(null);
  readonly dense = input(false);

  readonly pageChange = output<number>();
  readonly retry = output<void>();

  actionKey(activity: GitCredentialActivity): string {
    return gitCredentialActivityActionKey(activity.action);
  }

  outcomeKey(activity: GitCredentialActivity): string {
    return gitCredentialActivityOutcomeKey(activity.outcome);
  }

  reasonKey(activity: GitCredentialActivity): string {
    return gitCredentialActivityReasonKey(activity.reasonCode);
  }

  outcomeTone(activity: GitCredentialActivity): 'success' | 'danger' | 'gold' | 'neutral' {
    return OUTCOME_TONE[activity.outcome] ?? 'neutral';
  }

  changeKey(field: GitCredentialChangeField): string {
    return CHANGE_KEY[field] ?? 'profile.gitCredentials.activity.changes.device_label';
  }

  changeText(change: GitCredentialActivity['changes'][number]): string {
    const empty = this.i18n.t('profile.gitCredentials.activity.changes.none');
    return this.i18n.t('profile.gitCredentials.activity.changes.value', {
      old: change.oldValue ?? empty,
      new: change.newValue ?? empty,
    });
  }
}
