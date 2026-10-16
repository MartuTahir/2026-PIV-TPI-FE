import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../../../core/http';
import { API } from '../../../../../core/config/api.config';
import {
  AdminTermsVersion,
  AdminTermsVersionRequest,
  LegalSettings,
  ScheduleTermsVersionRequest,
} from './admin-terms.model';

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

  create(body: AdminTermsVersionRequest): Observable<AdminTermsVersion> {
    return this.http.post<AdminTermsVersion, AdminTermsVersionRequest>(
      API.adminTermsVersions,
      body,
    );
  }

  update(id: string, body: AdminTermsVersionRequest): Observable<AdminTermsVersion> {
    return this.http.patch<AdminTermsVersion, AdminTermsVersionRequest>(
      API.adminTermsVersion(id),
      body,
    );
  }

  schedule(id: string, body: ScheduleTermsVersionRequest): Observable<AdminTermsVersion> {
    return this.http.post<AdminTermsVersion, ScheduleTermsVersionRequest>(
      API.adminTermsVersionSchedule(id),
      body,
    );
  }

  cancel(id: string): Observable<AdminTermsVersion> {
    return this.http.post<AdminTermsVersion, Record<string, never>>(
      API.adminTermsVersionCancel(id),
      {},
    );
  }

  deleteDraft(id: string): Observable<void> {
    return this.http.delete<void>(API.adminTermsVersion(id));
  }

  updateSettings(body: Partial<LegalSettings>): Observable<LegalSettings> {
    return this.http.patch<LegalSettings, Partial<LegalSettings>>(API.adminLegalSettings, body);
  }
}
