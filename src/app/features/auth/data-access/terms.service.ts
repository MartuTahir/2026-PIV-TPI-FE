import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { API } from '../../../core/config/api.config';
import { I18nPort } from '../../../core/i18n';
import {
  AcceptTermsRequest,
  DismissTermsNoticeRequest,
  MyTermsHistoryPageResponse,
  TermsHistoryPageResponse,
  TermsOfServiceDocument,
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
  ): HttpResourceRef<TermsHistoryPageResponse | undefined> {
    return this.http.resource<TermsHistoryPageResponse>(() => ({
      url: API.termsHistory,
      params: { locale: this.i18n.lang(), page: page(), size: pageSize },
    }));
  }

  /** The caller's own `ACCEPTED`/`REVOKED` log, paginated (DEC-T13). */
  myHistoryResource(
    page: () => number,
    pageSize = 10,
  ): HttpResourceRef<MyTermsHistoryPageResponse | undefined> {
    return this.http.resource<MyTermsHistoryPageResponse>(() => ({
      url: API.myTermsHistory,
      params: { page: page(), size: pageSize },
    }));
  }

  acceptTerms(termsVersion: string): Observable<void> {
    return this.http.post<void, AcceptTermsRequest>(API.acceptTerms, { termsVersion });
  }

  /**
   * Marks a notice as seen without formally accepting it (scenarios 4a/5a). Defaults to
   * the current ACTIVE version; pass the upcoming SCHEDULED version's own code to mark
   * that one seen instead, so its "a new version is coming" notice stops nagging.
   */
  dismissTermsNotice(versionCode?: string): Observable<void> {
    return this.http.post<void, DismissTermsNoticeRequest>(API.dismissTermsNotice, {
      versionCode,
    });
  }

  /** Voluntary withdrawal: clears the acceptance and ends the session (DEC-T10). */
  revokeTerms(): Observable<void> {
    return this.http.post<void, Record<string, never>>(API.revokeTerms, {});
  }

  /**
   * Withdraws an early acceptance of the upcoming SCHEDULED version (DEC-T01).
   * Unlike {@link revokeTerms}, this never ends the session: the ACTIVE
   * version's own acceptance was never touched by accepting early.
   */
  withdrawPreAcceptance(): Observable<void> {
    return this.http.post<void, Record<string, never>>(API.withdrawPreAcceptance, {});
  }
}
