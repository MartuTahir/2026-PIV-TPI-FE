import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, from, map, switchMap } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { API } from '../../../core/config/api.config';
import { MeResponse, PublicProfile } from '../../../core/models/auth.model';
import {
  CreateWhitelistRequest,
  WhitelistRequest,
} from '../../admin/data-access/admin-users.model';
import { ProfileDetails, UpdateProfileDetailsRequest } from './profile-details.models';
import {
  NotificationPreference,
  NotificationPreferenceKey,
  NotificationPreferencesResponse,
  NotificationPreferencesService,
} from './notification-preferences.service';

/** Presigned upload target returned by users-service for an avatar PUT. */
export interface AvatarUploadUrl {
  url: string;
  key: string;
  expiresAt: string;
}

/** Image types and size users-service accepts for the avatar. */
export const AVATAR_CONTENT_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];
export const AVATAR_MAX_BYTES = 5 * 1024 * 1024;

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
  private readonly notificationPreferencesService = inject(NotificationPreferencesService);

  notificationPreferences(): Observable<NotificationPreferencesResponse> {
    return this.notificationPreferencesService.get();
  }

  updateNotificationPreference(
    key: NotificationPreferenceKey,
    enabled: boolean,
  ): Observable<NotificationPreference> {
    return this.notificationPreferencesService.update(key, enabled);
  }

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

  /**
   * The caller's extended profile as a resource: it loads on creation, exposes
   * loading and error state, and `set()` swaps in the answer of a save.
   * Fields never set come back `null`, never a 404.
   */
  profileDetailsResource(): HttpResourceRef<ProfileDetails | undefined> {
    return this.httpService.resource<ProfileDetails>(() => ({
      url: API.profileDetails,
    }));
  }

  /** Partial update of the caller's extended profile; answers the profile after the change. */
  updateProfileDetails(body: UpdateProfileDetailsRequest): Observable<ProfileDetails> {
    return this.httpService.patch<ProfileDetails, UpdateProfileDetailsRequest>(
      API.profileDetails,
      body,
    );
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
    return this.httpService.post<WhitelistRequest>(API.whitelistRequests, body);
  }

  /** Step 1: ask users-service for a presigned PUT url. */
  requestAvatarUpload(file: File): Observable<AvatarUploadUrl> {
    return this.httpService.post<AvatarUploadUrl>(API.avatarUploadUrl, {
      contentType: file.type,
      size: file.size,
    });
  }

  /**
   * Step 2: PUT the bytes straight to object storage.
   *
   * Native `fetch` on purpose: the target is another origin and must carry no
   * cookies, interceptors or Authorization header (storage rejects a request
   * with two signatures). Content-Type must match the one signed in step 1.
   */
  uploadAvatarBytes(url: string, file: File): Observable<void> {
    return from(
      fetch(url, {
        method: 'PUT',
        body: file,
        headers: { 'Content-Type': file.type },
        credentials: 'omit',
      }),
    ).pipe(
      map(res => {
        if (!res.ok) throw new Error(`Avatar upload failed with status ${res.status}`);
      }),
    );
  }

  /** Step 3: tell users-service the object is uploaded. */
  confirmAvatar(key: string): Observable<MeResponse> {
    return this.httpService.put<MeResponse>(API.avatar, { key });
  }

  deleteAvatar(): Observable<void> {
    return this.httpService.delete<void>(API.avatar);
  }

  /**
   * Whitelist requests, so the admin profile can count the pending ones.
   * ADMIN/GESTOR only; same endpoint the admin slice reviews them with.
   */
  whitelistRequests(): Observable<WhitelistRequest[]> {
    return this.httpService.get<WhitelistRequest[]>(API.whitelistRequests);
  }

  /** Active enrollments of the signed-in student (STUDENT only). */
  myEnrollments(): Observable<StudentEnrollment[]> {
    return this.httpService.get<StudentEnrollment[]>(MY_ENROLLMENTS_ENDPOINT);
  }

  /** Request url, PUT bytes, confirm; emits the updated profile. */
  uploadAvatar(file: File): Observable<MeResponse> {
    return this.requestAvatarUpload(file).pipe(
      switchMap(({ url, key }) => this.uploadAvatarBytes(url, file).pipe(map(() => key))),
      switchMap(key => this.confirmAvatar(key)),
    );
  }
}
