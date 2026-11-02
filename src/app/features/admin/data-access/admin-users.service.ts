import { Injectable, inject } from '@angular/core';
import { HttpContext } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { API } from '../../../core/config/api.config';
import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST, skipErrorToast } from '../../../core/interceptors/auth.interceptor';
import { AccountStatus } from '../../../core/models/auth.model';
import { SpringPage } from '../../../core/pagination/pagination';
import {
  AddEmailRequest,
  AdminUser,
  ChangeRoleRequest,
  CreateWhitelistRequest,
  DeleteUserRequest,
  ReviewWhitelistRequest,
  WhitelistListQuery,
  WhitelistPageResponse,
  WhitelistRequest,
  WhitelistRequestPageResponse,
  WhitelistRequestStatus,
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

  /** The delete modal explains every failure itself, so there is no global toast. */
  deleteUser(id: string, body: DeleteUserRequest): Observable<void> {
    return this.http.deleteWithBody<void, DeleteUserRequest>(API.userById(id), body, {
      context: skipErrorToast(),
    });
  }

  /** The role drawer explains every failure itself, so there is no global toast. */
  changeRole(id: string, body: ChangeRoleRequest): Observable<AdminUser> {
    return this.http.patch<AdminUser, ChangeRoleRequest>(API.userRole(id), body, {
      context: skipErrorToast(),
    });
  }

  createWhitelistRequest(body: CreateWhitelistRequest): Observable<WhitelistRequest> {
    return this.http.post<WhitelistRequest, CreateWhitelistRequest>(API.whitelistRequests, body);
  }

  /**
   * ADMIN/GESTOR direct add — POST /api/users/whitelist (DEC-29). Both callers (the new user
   * drawer and the whitelist page) explain every failure themselves, so there is no global toast.
   */
  addEmailToWhitelist(body: AddEmailRequest): Observable<{ id: string }> {
    return this.http.post<{ id: string }, AddEmailRequest>(API.whitelist, body, {
      context: skipErrorToast(),
    });
  }

  /**
   * ADMIN/GESTOR whitelist page — GET /api/users/whitelist.
   * @param query optional email search, roles and order, applied by the backend across the whole
   *   whitelist before counting and paging. Blank or empty ones are left out, so a plain page
   *   request stays the legacy `page`/`size` call.
   * The page explains the failure itself, so there is no global toast.
   */
  listWhitelist(
    page = 0,
    size = 10,
    query: WhitelistListQuery = {},
  ): Observable<WhitelistPageResponse> {
    const params: Record<string, string | number> = { page, size };
    const email = query.email?.trim();
    if (email) params['email'] = email;
    if (query.roles?.length) params['role'] = query.roles.join(',');
    if (query.sort) {
      params['sort'] = query.sort;
      params['direction'] = query.direction ?? 'asc';
    }
    return this.http.get<WhitelistPageResponse>(API.whitelist, {
      params,
      context: skipErrorToast(),
    });
  }

  /**
   * ADMIN/GESTOR remove from whitelist — DELETE /api/users/whitelist/{id}. The whitelist page
   * words the failure in its own toast, so the global one would repeat it.
   */
  removeWhitelistEntry(id: string): Observable<void> {
    return this.http.delete<void>(`${API.whitelist}/${id}`, { context: skipErrorToast() });
  }

  /** Reissues an expired invitation for an existing whitelist entry. */
  resendStaffInvitation(id: string): Observable<unknown> {
    return this.http.post<unknown, Record<string, never>>(API.staffInvitationResend(id), {});
  }

  /**
   * ADMIN/GESTOR review queue — GET /api/users/whitelist/requests (DEC-29).
   * Skips the interceptor's toast: the whitelist page explains the failure in its own callout.
   */
  listWhitelistRequests(): Observable<WhitelistRequest[]> {
    return this.http.get<WhitelistRequest[]>(API.whitelistRequests, {
      context: skipErrorToast(),
    });
  }

  /**
   * One page of the review queue, newest first, optionally narrowed to one status —
   * GET /api/users/whitelist/requests/paged. Its `totalElements` counts the whole filtered
   * queue, so a caller can show "N pending" without downloading every request.
   * `quiet` skips the interceptor's error toast, for a caller that explains the failure itself.
   */
  listWhitelistRequestsPage(
    options: {
      status?: WhitelistRequestStatus;
      page?: number;
      size?: number;
      quiet?: boolean;
    } = {},
  ): Observable<WhitelistRequestPageResponse> {
    const params: Record<string, string | number> = {
      page: options.page ?? 0,
      size: options.size ?? 10,
    };
    if (options.status) params['status'] = options.status;
    return this.http.get<WhitelistRequestPageResponse>(API.whitelistRequestsPaged, {
      params,
      context: new HttpContext().set(SKIP_ERROR_TOAST, options.quiet ?? false),
    });
  }

  /** The whitelist page words the failure in its own toast, so the global one would repeat it. */
  reviewWhitelistRequest(id: string, body: ReviewWhitelistRequest): Observable<void> {
    return this.http.patch<void, ReviewWhitelistRequest>(API.whitelistRequestById(id), body, {
      context: skipErrorToast(),
    });
  }
}
