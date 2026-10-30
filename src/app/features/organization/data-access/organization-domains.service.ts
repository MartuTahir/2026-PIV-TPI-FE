import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable } from 'rxjs';

import { API } from '../../../core/config/api.config';
import { HttpGenericService } from '../../../core/http/http-generic.service';
import {
  OrganizationEmailDomains,
  OrganizationEmailDomainsImpact,
  UpdateMyOrganizationEmailDomainsRequest,
} from './organization-domains.models';

/** Reads the current organization's domain policy and updates it from platform administration. */
@Injectable({ providedIn: 'root' })
export class OrganizationDomainsService {
  private readonly http = inject(HttpGenericService);

  currentOrganization(): HttpResourceRef<OrganizationEmailDomains | undefined> {
    return this.http.resource(() => API.myOrganizationEmailDomains);
  }

  previewCurrentOrganization(
    domains: readonly string[],
  ): Observable<OrganizationEmailDomainsImpact> {
    return this.http.post<OrganizationEmailDomainsImpact, UpdateMyOrganizationEmailDomainsRequest>(
      API.myOrganizationEmailDomainsImpact,
      { domains },
    );
  }

  updateCurrentOrganization(domains: readonly string[]): Observable<void> {
    return this.http.put<void, UpdateMyOrganizationEmailDomainsRequest>(
      API.myOrganizationEmailDomains,
      { domains },
    );
  }
}
