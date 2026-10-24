import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpContext } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API } from '../../../core/config/api.config';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import {
  AddEmailRequest,
  AdminUser,
  ChangeRoleRequest,
  CreateWhitelistRequest,
  DeleteUserRequest,
  ReviewWhitelistRequest,
  WhitelistPageResponse,
  WhitelistRequest,
} from './admin-users.model';

@Injectable({ providedIn: 'root' })
export class AdminUsersService {
  private readonly http = inject(HttpClient);

  /**
   * ADMIN directory — GET /api/users (active accounts, newest first).
   * @param options `quiet` skips the interceptor's error toast, for a caller that explains the failure itself.
   */
  listUsers(options: { quiet?: boolean } = {}): Observable<AdminUser[]> {
    return this.http.get<AdminUser[]>(API.users, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, options.quiet ?? false),
    });
  }

  deleteUser(id: string, body: DeleteUserRequest): Observable<void> {
    return this.http.request<void>('delete', API.userById(id), { body });
  }

  changeRole(id: string, body: ChangeRoleRequest): Observable<AdminUser> {
    return this.http.patch<AdminUser>(API.userRole(id), body);
  }

  createWhitelistRequest(body: CreateWhitelistRequest): Observable<WhitelistRequest> {
    return this.http.post<WhitelistRequest>(API.whitelistRequests, body);
  }

  /** ADMIN/GESTOR direct add — POST /api/users/whitelist (DEC-29). */
  addEmailToWhitelist(body: AddEmailRequest): Observable<{ id: string }> {
    return this.http.post<{ id: string }>(API.whitelist, body);
  }

  /** ADMIN/GESTOR whitelist page — GET /api/users/whitelist. */
  listWhitelist(page = 0, size = 10): Observable<WhitelistPageResponse> {
    return this.http.get<WhitelistPageResponse>(API.whitelist, { params: { page, size } });
  }

  /** ADMIN/GESTOR remove from whitelist — DELETE /api/users/whitelist/{id}. */
  removeWhitelistEntry(id: string): Observable<void> {
    return this.http.delete<void>(`${API.whitelist}/${id}`);
  }

  /** Reissues an expired invitation for an existing whitelist entry. */
  resendStaffInvitation(id: string): Observable<unknown> {
    return this.http.post<unknown>(API.staffInvitationResend(id), {});
  }

  /** ADMIN/GESTOR review queue — GET /api/users/whitelist/requests (DEC-29). */
  listWhitelistRequests(): Observable<WhitelistRequest[]> {
    return this.http.get<WhitelistRequest[]>(API.whitelistRequests);
  }

  reviewWhitelistRequest(id: string, body: ReviewWhitelistRequest): Observable<void> {
    return this.http.patch<void>(API.whitelistRequestById(id), body);
  }
}
