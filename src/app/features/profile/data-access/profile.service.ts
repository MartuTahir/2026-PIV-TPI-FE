import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { API } from '../../../core/config/api.config';
import { SKIP_CASE_CONVERSION } from '../../../core/interceptors/case-converter.interceptor';
import { MeResponse, PublicProfile } from '../../../core/models/auth.model';
import {
  CreateWhitelistRequest,
  WhitelistRequest,
} from '../../admin/data-access/admin-users.model';

/** users-service is camelCase-native (Java records, no snake_case Jackson strategy). */
const USERS_REQUEST_OPTIONS = { context: new HttpContext().set(SKIP_CASE_CONVERSION, true) };

/**
 * Course (Tema 02) path with the enrollments of the signed-in student. Also read by
 * Accounting; duplicated on purpose so each feature keeps its own data-access.
 */
const MY_ENROLLMENTS_ENDPOINT = '/course/enrollments/me';

/** One active enrollment of the signed-in student (`GET /course/enrollments/me`). */
export interface StudentEnrollment {
  enrollmentId: string;
  cohortId: string;
  courseBaseName: string;
  /** e.g. `ACTIVE`. */
  cohortStatus: string;
  /** ISO date (`yyyy-MM-dd`). */
  startDate: string;
  /** ISO date (`yyyy-MM-dd`). */
  endDate: string;
}

/**
 * Data-access for the Profile feature.
 *
 * Migrated from `frontend-users` `core/services/profile.service.ts`.
 */
@Injectable({ providedIn: 'root' })
export class ProfileService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * The signed-in user, read from the Gateway.
   *
   * NOTE: this lives in the feature instead of `core/auth/auth.service.ts`
   * because that service is still wired to the local mock server and exposes
   * no `me()`. Move it to AuthService once it speaks the real
   * `/api/users/me` contract.
   */
  me(): Observable<MeResponse> {
    return this.httpService.get<MeResponse>(API.me);
  }

  /** Another user's public profile: first name, last name, GitHub handle, avatar. */
  getPublicProfile(id: string): Observable<PublicProfile> {
    return this.httpService.get<PublicProfile>(API.profile(id));
  }

  /**
   * Ask for an email to be whitelisted.
   *
   * NOTE: the call lives here, duplicated from `AdminUsersService`, because
   * this is the self-service request (any professor/gestor asking for an
   * email), not the admin review of it — different roles, different vertical
   * slice, per the Container/Presentational + feature-slice convention.
   */
  createWhitelistRequest(body: CreateWhitelistRequest): Observable<WhitelistRequest> {
    return this.httpService.post<WhitelistRequest>(
      API.whitelistRequests,
      body,
      USERS_REQUEST_OPTIONS,
    );
  }

  /**
   * Whitelist requests, so the admin profile can count the pending ones.
   * ADMIN/GESTOR only; same endpoint the admin slice reviews them with.
   */
  whitelistRequests(): Observable<WhitelistRequest[]> {
    return this.httpService.get<WhitelistRequest[]>(API.whitelistRequests, USERS_REQUEST_OPTIONS);
  }

  /** Active enrollments of the signed-in student (STUDENT only). */
  myEnrollments(): Observable<StudentEnrollment[]> {
    return this.httpService.get<StudentEnrollment[]>(MY_ENROLLMENTS_ENDPOINT);
  }
}
