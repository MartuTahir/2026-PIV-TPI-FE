import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable } from 'rxjs';

import { API } from '../../../core/config/api.config';
import { skipErrorToast } from '../../../core/http/http-context-tokens';
import { HttpGenericService } from '../../../core/http/http-generic.service';
import {
  OrganizationEmailDomains,
  OrganizationEmailDomainsImpact,
  UpdateMyOrganizationEmailDomainsRequest,
} from './organization-domains.models';

/**
 * Options of a request whose failure the screen shows itself, so the global toast is skipped.
 * A new context per request, because the interceptor writes to it.
 */
function quiet(): { context: HttpContext } {
  return { context: skipErrorToast() };
}

/**
 * Reads the current organization's domain policy and updates it from platform administration.
 * Its only screen shows every failure itself (load state, impact notice, field and save errors),
 * so no request toasts.
 */
@Injectable({ providedIn: 'root' })
export class OrganizationDomainsService {
  private readonly http = inject(HttpGenericService);

  currentOrganization(): HttpResourceRef<OrganizationEmailDomains | undefined> {
    return this.http.resource(() => ({ url: API.myOrganizationEmailDomains, ...quiet() }));
  }

  previewCurrentOrganization(
    domains: readonly string[],
  ): Observable<OrganizationEmailDomainsImpact> {
    return this.http.post<OrganizationEmailDomainsImpact, UpdateMyOrganizationEmailDomainsRequest>(
      API.myOrganizationEmailDomainsImpact,
      { domains },
      quiet(),
    );
  }

  updateCurrentOrganization(domains: readonly string[]): Observable<void> {
    return this.http.put<void, UpdateMyOrganizationEmailDomainsRequest>(
      API.myOrganizationEmailDomains,
      { domains },
      quiet(),
    );
  }
}
