import { Injectable, inject } from '@angular/core';
import { HttpContext } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { API } from '../../../core/config/api.config';
import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { AccountStatus } from '../../../core/models/auth.model';
import { SpringPage } from '../../../core/pagination/pagination';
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
  private readonly http = inject(HttpGenericService);

  /**
   * ADMIN directory — GET /api/users (active accounts, newest first).
   * @param options `quiet` skips the interceptor's error toast, for a caller that explains the failure itself.
   */
  listUsers(options: { quiet?: boolean } = {}): Observable<AdminUser[]> {
    return this.http.get<AdminUser[]>(API.users, {
      context: new HttpContext().set(SKIP_ERROR_TOAST, options.quiet ?? false),
    });
  }

  /**
   * How many accounts are in an account state — GET /api/users/paged?status=...&size=1.
   * Only `totalElements` is read, so a count never downloads the directory.
   * @param status account state to count
   * @param options `quiet` skips the interceptor's error toast, for a caller that explains the failure itself.
   */
  countUsersByStatus(status: AccountStatus, options: { quiet?: boolean } = {}): Observable<number> {
    return this.http
      .get<SpringPage<AdminUser>>(API.usersPaged, {
        params: { status, size: 1 },
        context: new HttpContext().set(SKIP_ERROR_TOAST, options.quiet ?? false),
      })
      .pipe(map(page => page.totalElements));
  }

  deleteUser(id: string, body: DeleteUserRequest): Observable<void> {
    return this.http.deleteWithBody<void, DeleteUserRequest>(API.userById(id), body);
  }

  changeRole(id: string, body: ChangeRoleRequest): Observable<AdminUser> {
    return this.http.patch<AdminUser, ChangeRoleRequest>(API.userRole(id), body);
  }

  createWhitelistRequest(body: CreateWhitelistRequest): Observable<WhitelistRequest> {
    return this.http.post<WhitelistRequest, CreateWhitelistRequest>(API.whitelistRequests, body);
  }

  /** ADMIN/GESTOR direct add — POST /api/users/whitelist (DEC-29). */
  addEmailToWhitelist(body: AddEmailRequest): Observable<{ id: string }> {
    return this.http.post<{ id: string }, AddEmailRequest>(API.whitelist, body);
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
    return this.http.post<unknown, Record<string, never>>(API.staffInvitationResend(id), {});
  }

  /** ADMIN/GESTOR review queue — GET /api/users/whitelist/requests (DEC-29). */
  listWhitelistRequests(): Observable<WhitelistRequest[]> {
    return this.http.get<WhitelistRequest[]>(API.whitelistRequests);
  }

  reviewWhitelistRequest(id: string, body: ReviewWhitelistRequest): Observable<void> {
    return this.http.patch<void, ReviewWhitelistRequest>(API.whitelistRequestById(id), body);
  }
}
