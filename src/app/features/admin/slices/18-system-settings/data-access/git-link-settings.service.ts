import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../../../../core/config/api.config';
import { HttpGenericService } from '../../../../../core/http';
import { OrganizationScopedStorageService } from '../../../../../core/organization/organization-scoped-storage.service';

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
 * Admin data access for the "git link required" onboarding switch of the signed-in organization
 * (`git_link_required`, Users). The resource is only created while the caller has validated the
 * organization capability, and it is read again when the organization or account changes, so the
 * switch of organization A is never shown, nor written, under organization B.
 */
@Injectable({ providedIn: 'root' })
export class GitLinkSettingsService {
  private readonly http = inject(HttpGenericService);
  private readonly scope = inject(OrganizationScopedStorageService).scope;

  settingsResource(enabled: () => boolean): HttpResourceRef<GitLinkSettings | undefined> {
    return this.http.resource<GitLinkSettings>(() => {
      // Reading the scope here refetches the value when the organization or account changes.
      this.scope();
      return enabled() ? API.myOrganizationGitLinkSettings : undefined;
    });
  }

  /** 409 when two admins write at the same time. */
  update(gitLinkRequired: boolean): Observable<GitLinkSettings> {
    return this.http.put<GitLinkSettings, { gitLinkRequired: boolean }>(
      API.myOrganizationGitLinkSettings,
      { gitLinkRequired },
    );
  }
}
