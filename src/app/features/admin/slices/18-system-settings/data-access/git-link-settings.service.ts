import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../../../../core/config/api.config';
import { HttpGenericService } from '../../../../../core/http';

/** Whether students must link a git provider to finish onboarding, and who last changed it. */
export interface GitLinkSettings {
  gitLinkRequired: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
}

/** Admin data access for the "git link required" onboarding switch. */
@Injectable({ providedIn: 'root' })
export class GitLinkSettingsService {
  private readonly http = inject(HttpGenericService);

  settingsResource(): HttpResourceRef<GitLinkSettings | undefined> {
    return this.http.resource<GitLinkSettings>(() => API.adminGitLinkSettings);
  }

  /** 409 when two admins write at the same time. */
  update(gitLinkRequired: boolean): Observable<GitLinkSettings> {
    return this.http.put<GitLinkSettings, { gitLinkRequired: boolean }>(API.adminGitLinkSettings, {
      gitLinkRequired,
    });
  }
}
