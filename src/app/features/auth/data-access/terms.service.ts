import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { API } from '../../../core/config/api.config';
import { I18nPort } from '../../../core/i18n';
import { PaginatedResponse } from '../../../core/models/api-response.model';
import {
  AcceptTermsRequest,
  TermsHistoryEvent,
  TermsOfServiceDocument,
  TermsVersionHistoryEntry,
} from '../../../core/models/auth.model';

/** Data access for the versionable terms of service (DEC-T01..T16). */
@Injectable({ providedIn: 'root' })
export class TermsService {
  private readonly http = inject(HttpGenericService);
  private readonly i18n = inject(I18nPort);

  /**
   * The active version plus the next `SCHEDULED` one, if any (DEC-T11), resolved in the
   * active language. Refetches automatically when the language changes.
   */
  currentTermsResource(): HttpResourceRef<TermsOfServiceDocument | undefined> {
    return this.http.resource<TermsOfServiceDocument>(() => ({
      url: API.terms,
      params: { locale: this.i18n.lang() },
    }));
  }

  /** One past version by its `versionCode`, resolved in the active language. */
  versionResource(
    versionCode: () => string | null,
  ): HttpResourceRef<TermsOfServiceDocument | undefined> {
    return this.http.resource<TermsOfServiceDocument>(() => {
      const code = versionCode();
      return code
        ? { url: API.termsVersion(code), params: { locale: this.i18n.lang() } }
        : undefined;
    });
  }

  /** Public, paginated, lightweight list of every `RETIRED` version (DEC-T14). */
  historyResource(
    page: () => number,
    pageSize = 10,
  ): HttpResourceRef<PaginatedResponse<TermsVersionHistoryEntry> | undefined> {
    return this.http.resource<PaginatedResponse<TermsVersionHistoryEntry>>(() => ({
      url: API.termsHistory,
      params: { locale: this.i18n.lang(), page: page(), size: pageSize },
    }));
  }

  /** The caller's own `ACCEPTED`/`REVOKED` log, paginated (DEC-T13). */
  myHistoryResource(
    page: () => number,
    pageSize = 10,
  ): HttpResourceRef<PaginatedResponse<TermsHistoryEvent> | undefined> {
    return this.http.resource<PaginatedResponse<TermsHistoryEvent>>(() => ({
      url: API.myTermsHistory,
      params: { page: page(), size: pageSize },
    }));
  }

  acceptTerms(termsVersion: string): Observable<void> {
    return this.http.post<void, AcceptTermsRequest>(API.acceptTerms, { termsVersion });
  }

  /** Marks the current notice as seen without formally accepting it (scenarios 4a/5a). */
  dismissTermsNotice(): Observable<void> {
    return this.http.post<void, Record<string, never>>(API.dismissTermsNotice, {});
  }

  /** Voluntary withdrawal: clears the acceptance and ends the session (DEC-T10). */
  revokeTerms(): Observable<void> {
    return this.http.post<void, Record<string, never>>(API.revokeTerms, {});
  }
}
