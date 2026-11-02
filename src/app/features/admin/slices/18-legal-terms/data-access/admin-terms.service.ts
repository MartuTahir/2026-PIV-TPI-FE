import { HttpContext, HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../../../core/interceptors/auth.interceptor';
import { skipCaseConversion } from '../../../../../core/interceptors/case-converter.interceptor';
import { API } from '../../../../../core/config/api.config';
import {
  AdminTermsVersion,
  AdminTermsVersionRequest,
  LegalSettings,
  ScheduleTermsVersionRequest,
  TermsAuditFilters,
  TermsAuditPage,
} from './admin-terms.model';

/**
 * `sections`/`changeSummary` are keyed by `Role`/`LangCode` (`STUDENT`, `es`, ...), not by
 * camelCase field names. The app-wide case-converter interceptor re-cases every object key
 * it sees - including those - and `STUDENT` (all uppercase) becomes `_s_t_u_d_e_n_t`, which
 * the backend then rejects as malformed JSON. `create`/`update` build the wire body by hand
 * and opt out of the interceptor (`skipCaseConversion`) so those keys reach the backend as-is.
 */
function toWireBody(body: AdminTermsVersionRequest): Record<string, unknown> {
  const wire: Record<string, unknown> = {
    sections: body.sections,
    change_summary: body.changeSummary,
  };
  // A draft has no code until it is scheduled: the backend wants the field absent, not `""`.
  if (body.versionCode?.trim()) {
    wire['version_code'] = body.versionCode;
  }
  return wire;
}

/** The day after a `YYYY-MM-DD`, as the same text (UTC calendar arithmetic). */
function nextDay(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

/** Admin data access for publishing/scheduling terms-of-service versions (DEC-T07). */
@Injectable({ providedIn: 'root' })
export class AdminTermsService {
  private readonly http = inject(HttpGenericService);

  /** The page shows a failed read in its own callout, so no global toast. */
  versionsResource(): HttpResourceRef<AdminTermsVersion[] | undefined> {
    return this.http.resource<AdminTermsVersion[]>(() => ({
      url: API.adminTermsVersions,
      context: quietContext(),
    }));
  }

  /**
   * The audit log, newest first, one page at a time. Nothing is asked while `query` gives nothing
   * (the audit is closed), and every filter that is left empty stays out of the request. The audit
   * panel shows a failed read in its own callout, so no global toast.
   */
  auditResource(
    query: () => { filters: TermsAuditFilters; page: number; size: number } | undefined,
  ): HttpResourceRef<TermsAuditPage | undefined> {
    return this.http.resource<TermsAuditPage>(() => {
      const asked = query();
      if (!asked) return undefined;
      const { filters, page, size } = asked;
      const params: Record<string, string | number> = { page, size };
      if (filters.action) params['action'] = filters.action;
      if (filters.version.trim()) params['version'] = filters.version.trim();
      if (filters.user.trim()) params['user'] = filters.user.trim();
      if (filters.role) params['role'] = filters.role;
      if (filters.from) params['from'] = `${filters.from}T00:00:00Z`;
      if (filters.to) params['to'] = `${nextDay(filters.to)}T00:00:00Z`;
      return { url: API.adminTermsAudit, params, context: quietContext() };
    });
  }

  settingsResource(): HttpResourceRef<LegalSettings | undefined> {
    return this.http.resource<LegalSettings>(() => API.adminLegalSettings);
  }

  /**
   * `201 Created`, body is just `{ id }` (not the full version) - callers reload the list for that.
   * The editor shows the failure beside the draft, so no global toast.
   */
  create(body: AdminTermsVersionRequest): Observable<{ id: string }> {
    return this.http.post<{ id: string }, Record<string, unknown>>(
      API.adminTermsVersions,
      toWireBody(body),
      { context: skipCaseConversion().set(SKIP_ERROR_TOAST, true) },
    );
  }

  /** `204 No Content` - no response body. The editor shows the failure, so no global toast. */
  update(id: string, body: AdminTermsVersionRequest): Observable<void> {
    return this.http.patch<void, Record<string, unknown>>(
      API.adminTermsVersion(id),
      toWireBody(body),
      { context: skipCaseConversion().set(SKIP_ERROR_TOAST, true) },
    );
  }

  /** `200 OK` with no response body. The page shows the failure, so no global toast. */
  schedule(id: string, body: ScheduleTermsVersionRequest): Observable<void> {
    return this.http.post<void, ScheduleTermsVersionRequest>(
      API.adminTermsVersionSchedule(id),
      body,
      { context: quietContext() },
    );
  }

  /** `200 OK` with no response body. The page shows the failure, so no global toast. */
  cancel(id: string): Observable<void> {
    return this.http.post<void, Record<string, never>>(
      API.adminTermsVersionCancel(id),
      {},
      { context: quietContext() },
    );
  }

  /** The page shows the failure, so no global toast. */
  deleteDraft(id: string): Observable<void> {
    return this.http.delete<void>(API.adminTermsVersion(id), { context: quietContext() });
  }

  updateSettings(body: Partial<LegalSettings>): Observable<LegalSettings> {
    return this.http.patch<LegalSettings, Partial<LegalSettings>>(API.adminLegalSettings, body);
  }
}

/**
 * Context of a mutation whose failure the page explains inline. A new one per request, because
 * the interceptor writes its retry mark into the context it receives.
 */
function quietContext(): HttpContext {
  return new HttpContext().set(SKIP_ERROR_TOAST, true);
}
