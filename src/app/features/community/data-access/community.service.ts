import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http/http-generic.service';
import { CohortCommunity, CohortMe, Forum } from './community.models';

const COMMUNITY_BASE = '/community';

/**
 * Service providing HTTP operations for the cohort community feature.
 */
@Injectable({
  providedIn: 'root',
})
export class CommunityService {
  private readonly http = inject(HttpGenericService);

  /**
   * Retrieves the cohort community, auto-provisioning it on first visit.
   */
  getCommunity(cohortId: string): Observable<CohortCommunity> {
    return this.http.get<CohortCommunity>(`${COMMUNITY_BASE}/cohorts/${cohortId}`);
  }

  /**
   * Retrieves the effective role and D8 permission matrix of the authenticated user in the cohort.
   */
  getMe(cohortId: string): Observable<CohortMe> {
    return this.http.get<CohortMe>(`${COMMUNITY_BASE}/cohorts/${cohortId}/me`);
  }

  /**
   * Lists the official forums of the cohort community.
   */
  getForums(cohortId: string): Observable<Forum[]> {
    return this.http.get<Forum[]>(`${COMMUNITY_BASE}/cohorts/${cohortId}/forums`);
  }
}
