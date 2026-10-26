import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable } from 'rxjs';

import { API } from '../../../../../core/config/api.config';
import { HttpGenericService } from '../../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../../core/interceptors/auth.interceptor';

/** Administrative response, camel-cased by the shared HTTP interceptor. */
export interface GlobalGitIntegration {
  provider: string;
  organization: string;
  apiBaseUrl: string;
  installationId: number;
  enabled: boolean;
  status: string;
  updatedAt: string;
}

export interface GlobalGitInstallationStart {
  authorizationUrl: string;
  expiresAt: string;
}

/** Read-only view of the global installation, independent of the settings draft. */
export interface GlobalGitField {
  loading: boolean;
  failed: boolean;
  organization: string;
  state: 'linked' | 'disabled' | 'attention';
  linking: boolean;
  disabled: boolean;
  message: string;
  result: string;
}

@Injectable({ providedIn: 'root' })
export class GlobalGitIntegrationService {
  private readonly http = inject(HttpGenericService);

  integrationResource(): HttpResourceRef<GlobalGitIntegration | undefined> {
    return this.http.resource<GlobalGitIntegration>(() => ({
      url: API.adminGlobalGitIntegration,
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    }));
  }

  startInstallation(): Observable<GlobalGitInstallationStart> {
    return this.http.post<GlobalGitInstallationStart>(
      `${API.adminGlobalGitIntegration}/installations`,
      null,
      { context: new HttpContext().set(SKIP_ERROR_TOAST, true) },
    );
  }
}
