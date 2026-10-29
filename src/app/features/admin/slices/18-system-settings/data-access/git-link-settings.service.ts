import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../../../../core/config/api.config';
import { HttpGenericService } from '../../../../../core/http';

/** Whether students must link a git provider to finish onboarding, and who last changed it. */
export interface GitLinkSettings {
  gitLinkRequired: boolean;
  updatedAt: string | null;
  /** Id of the ADMIN who wrote the current value. */
  updatedBy: string | null;
  /** Their full name; null when there is no author or the account is gone. */
  updatedByName: string | null;
}

/**
 * Admin data access for the "git link required" onboarding switch. It is a Users platform policy,
 * so the resource is only created while the caller has validated the platform capability: an
 * organization session must not reach the endpoint, not even to absorb a 403.
 */
@Injectable({ providedIn: 'root' })
export class GitLinkSettingsService {
  private readonly http = inject(HttpGenericService);

  settingsResource(enabled: () => boolean): HttpResourceRef<GitLinkSettings | undefined> {
    return this.http.resource<GitLinkSettings>(() =>
      enabled() ? API.adminGitLinkSettings : undefined,
    );
  }

  /** 409 when two admins write at the same time. */
  update(gitLinkRequired: boolean): Observable<GitLinkSettings> {
    return this.http.put<GitLinkSettings, { gitLinkRequired: boolean }>(API.adminGitLinkSettings, {
      gitLinkRequired,
    });
  }
}
