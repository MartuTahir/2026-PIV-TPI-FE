import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../../core/http';
import { skipCaseConversion } from '../../../../../core/interceptors/case-converter.interceptor';
import { API } from '../../../../../core/config/api.config';
import {
  AdminTermsVersion,
  AdminTermsVersionRequest,
  LegalSettings,
  ScheduleTermsVersionRequest,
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
  if (body.versionCode !== undefined) {
    wire['version_code'] = body.versionCode;
  }
  return wire;
}

/** Admin data access for publishing/scheduling terms-of-service versions (DEC-T07). */
@Injectable({ providedIn: 'root' })
export class AdminTermsService {
  private readonly http = inject(HttpGenericService);

  versionsResource(): HttpResourceRef<AdminTermsVersion[] | undefined> {
    return this.http.resource<AdminTermsVersion[]>(() => API.adminTermsVersions);
  }

  settingsResource(): HttpResourceRef<LegalSettings | undefined> {
    return this.http.resource<LegalSettings>(() => API.adminLegalSettings);
  }

  /** `201 Created`, body is just `{ id }` (not the full version) - callers reload the list for that. */
  create(body: AdminTermsVersionRequest): Observable<{ id: string }> {
    return this.http.post<{ id: string }, Record<string, unknown>>(
      API.adminTermsVersions,
      toWireBody(body),
      { context: skipCaseConversion() },
    );
  }

  /** `204 No Content` - no response body. */
  update(id: string, body: AdminTermsVersionRequest): Observable<void> {
    return this.http.patch<void, Record<string, unknown>>(
      API.adminTermsVersion(id),
      toWireBody(body),
      { context: skipCaseConversion() },
    );
  }

  /** `200 OK` with no response body. */
  schedule(id: string, body: ScheduleTermsVersionRequest): Observable<void> {
    return this.http.post<void, ScheduleTermsVersionRequest>(
      API.adminTermsVersionSchedule(id),
      body,
    );
  }

  /** `200 OK` with no response body. */
  cancel(id: string): Observable<void> {
    return this.http.post<void, Record<string, never>>(API.adminTermsVersionCancel(id), {});
  }

  deleteDraft(id: string): Observable<void> {
    return this.http.delete<void>(API.adminTermsVersion(id));
  }

  updateSettings(body: Partial<LegalSettings>): Observable<LegalSettings> {
    return this.http.patch<LegalSettings, Partial<LegalSettings>>(API.adminLegalSettings, body);
  }
}
