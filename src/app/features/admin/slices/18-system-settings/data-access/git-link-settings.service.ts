import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../../../../core/config/api.config';
import { HttpGenericService, skipErrorToast } from '../../../../../core/http';

/** Whether students must link a git provider to finish onboarding, and who last changed it. */
export interface GitLinkSettings {
  gitLinkRequired: boolean;
  updatedAt: string | null;
  /** Id of the ADMIN who wrote the current value. */
  updatedBy: string | null;
  /** Their full name; null when there is no author or the account is gone. */
  updatedByName: string | null;
}

/** Admin data access for the "git link required" onboarding switch. */
@Injectable({ providedIn: 'root' })
export class GitLinkSettingsService {
  private readonly http = inject(HttpGenericService);

  /** The settings screen shows a failed read beside the switch, with a retry: no global toast. */
  settingsResource(): HttpResourceRef<GitLinkSettings | undefined> {
    return this.http.resource<GitLinkSettings>(() => ({
      url: API.adminGitLinkSettings,
      context: skipErrorToast(),
    }));
  }

  /**
   * 409 when two admins write at the same time. The settings screen shows a failure next to the
   * switch and in its save summary, so there is no global toast.
   */
  update(gitLinkRequired: boolean): Observable<GitLinkSettings> {
    return this.http.put<GitLinkSettings, { gitLinkRequired: boolean }>(
      API.adminGitLinkSettings,
      { gitLinkRequired },
      { context: skipErrorToast() },
    );
  }
}
