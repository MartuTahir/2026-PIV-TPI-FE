import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpContext } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API } from '../../../core/config/api.config';
import { SKIP_CASE_CONVERSION } from '../../../core/interceptors/case-converter.interceptor';
import {
  AddEmailRequest,
  AdminUser,
  ChangeRoleRequest,
  CreateUserRequest,
  CreateWhitelistRequest,
  DeleteUserRequest,
  ReviewWhitelistRequest,
  WhitelistPageResponse,
  WhitelistRequest,
} from './admin-users.model';

/** users-service is camelCase-native (Java records, no snake_case Jackson strategy). */
const USERS_REQUEST_OPTIONS = { context: new HttpContext().set(SKIP_CASE_CONVERSION, true) };

@Injectable({ providedIn: 'root' })
export class AdminUsersService {
  private readonly http = inject(HttpClient);

  /** ADMIN directory — GET /api/users (active accounts, newest first). */
  listUsers(): Observable<AdminUser[]> {
    return this.http.get<AdminUser[]>(API.users);
  }

  createUser(body: CreateUserRequest): Observable<AdminUser> {
    return this.http.post<AdminUser>(API.users, body, USERS_REQUEST_OPTIONS);
  }

  deleteUser(id: string, body: DeleteUserRequest): Observable<void> {
    return this.http.request<void>('delete', API.userById(id), {
      body,
      ...USERS_REQUEST_OPTIONS,
    });
  }

  changeRole(id: string, body: ChangeRoleRequest): Observable<AdminUser> {
    return this.http.patch<AdminUser>(API.userRole(id), body, USERS_REQUEST_OPTIONS);
  }

  createWhitelistRequest(body: CreateWhitelistRequest): Observable<WhitelistRequest> {
    return this.http.post<WhitelistRequest>(API.whitelistRequests, body, USERS_REQUEST_OPTIONS);
  }

  /** ADMIN direct add — POST /api/users/whitelist (DEC-29). */
  addEmailToWhitelist(body: AddEmailRequest): Observable<{ id: string }> {
    return this.http.post<{ id: string }>(API.whitelist, body, USERS_REQUEST_OPTIONS);
  }

  /** ADMIN/GESTOR whitelist page — GET /api/users/whitelist. */
  listWhitelist(page = 0, size = 10): Observable<WhitelistPageResponse> {
    return this.http.get<WhitelistPageResponse>(API.whitelist, { params: { page, size } });
  }

  /** ADMIN remove from whitelist — DELETE /api/users/whitelist/{id}. */
  removeWhitelistEntry(id: string): Observable<void> {
    return this.http.delete<void>(`${API.whitelist}/${id}`);
  }

  /** ADMIN review queue — GET /api/users/whitelist/requests (DEC-29). */
  listWhitelistRequests(): Observable<WhitelistRequest[]> {
    return this.http.get<WhitelistRequest[]>(API.whitelistRequests);
  }

  reviewWhitelistRequest(id: string, body: ReviewWhitelistRequest): Observable<void> {
    return this.http.patch<void>(API.whitelistRequestById(id), body, USERS_REQUEST_OPTIONS);
  }
}
