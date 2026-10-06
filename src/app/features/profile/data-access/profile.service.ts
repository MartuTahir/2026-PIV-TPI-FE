import { HttpBackend, HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, switchMap } from 'rxjs';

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

/** Extended profile of the signed-in user (`GET /api/users/me/profile-details`). */
export interface ProfileDetails {
  country: string | null;
  city: string | null;
  timeZone: string | null;
  /** Free-text short bio, up to {@link PROFILE_DESCRIPTION_MAX_LENGTH} characters. */
  description: string | null;
  emailVisibleToCourse: boolean;
  firstAccessAt: string | null;
  lastAccessAt: string | null;
}

/** users-service rejects longer descriptions with a `validation` problem. */
export const PROFILE_DESCRIPTION_MAX_LENGTH = 250;

/** Image types and size users-service accepts for the avatar. */
export const AVATAR_CONTENT_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];
export const AVATAR_MAX_BYTES = 5 * 1024 * 1024;

/** Presigned upload slot (`POST /api/users/me/avatar/upload-url`). */
interface AvatarUploadSlot {
  url: string;
  key: string;
  expiresAt: string;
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
   * Bypasses every interceptor: the presigned storage URL lives outside the Gateway,
   * must not carry the session cookies and expects the raw bytes untouched.
   */
  private readonly storageHttp = new HttpClient(inject(HttpBackend));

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

  /** Extended profile; never 404, unset fields come back as `null`. */
  profileDetails(): Observable<ProfileDetails> {
    return this.httpService.get<ProfileDetails>(API.meProfileDetails, USERS_REQUEST_OPTIONS);
  }

  /** Saves the short bio; a blank value clears it. */
  updateDescription(description: string): Observable<ProfileDetails> {
    return this.httpService.patch<ProfileDetails>(
      API.meProfileDetails,
      { description },
      USERS_REQUEST_OPTIONS,
    );
  }

  /**
   * Uploads a new profile photo in three steps: ask for a presigned URL, PUT the bytes
   * there with the same Content-Type (it is part of the signature), then confirm the key.
   * Emits the profile with the new `avatarUrl`.
   */
  uploadAvatar(file: File): Observable<MeResponse> {
    return this.httpService
      .post<AvatarUploadSlot>(
        API.meAvatarUploadUrl,
        { contentType: file.type, size: file.size },
        USERS_REQUEST_OPTIONS,
      )
      .pipe(
        switchMap(slot =>
          this.storageHttp
            .put(slot.url, file, { headers: { 'Content-Type': file.type } })
            .pipe(map(() => slot.key)),
        ),
        switchMap(key =>
          this.httpService.put<MeResponse>(API.meAvatar, { key }, USERS_REQUEST_OPTIONS),
        ),
      );
  }

  /** Removes the profile photo; idempotent. */
  removeAvatar(): Observable<void> {
    return this.httpService.delete<void>(API.meAvatar, USERS_REQUEST_OPTIONS);
  }
}
