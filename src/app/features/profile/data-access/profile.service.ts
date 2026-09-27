import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { API } from '../../../core/config/api.config';
import { MeResponse, PublicProfile } from '../../../core/models/auth.model';
import {
  CreateWhitelistRequest,
  WhitelistRequest,
} from '../../admin/data-access/admin-users.model';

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
   * NOTE: the call lives here rather than in the Admin feature because
   * `features/admin/data-access/admin-users.service.ts` — the only other place
   * that declares it — imports `../models/admin.model`, which does not exist,
   * and exports a second class also named `AdminService`. Neither the file nor
   * the branch it landed on compiles. Point this at AdminUsersService once that
   * file is repaired.
   */
  createWhitelistRequest(body: CreateWhitelistRequest): Observable<WhitelistRequest> {
    return this.httpService.post<WhitelistRequest>(API.whitelistRequests, body);
  }
}
