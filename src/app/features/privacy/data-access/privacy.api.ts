import {
  HttpClient,
  HttpContext,
  HttpResourceRef,
  HttpResourceRequest,
} from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable } from 'rxjs';

import { API } from '../../../core/config/api.config';
import { HttpGenericService, skipErrorToast } from '../../../core/http';
import { mapBlobProblem } from '../../../core/http/blob-problem';
import { I18nPort } from '../../../core/i18n';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';

import type {
  AiConsent,
  CreateRequestBody,
  DataRequest,
  EvidenceUploaded,
  IntakeBody,
  Objection,
  Page,
  PrivacyOverview,
  PublicTerms,
  StrongConfirmation,
  Term,
} from './privacy.models';

/**
 * Calls of the person who exercises their own rights. Every command is quiet (`skipErrorToast`)
 * because the dialog or the form that sent it explains the failure; every read is a resource whose
 * `error()` the screen shows.
 */
@Injectable({ providedIn: 'root' })
export class PrivacyApi {
  private readonly http = inject(HttpGenericService);
  private readonly client = inject(HttpClient);
  private readonly i18n = inject(I18nPort);

  private quiet(): HttpContext {
    return new HttpContext().set(SKIP_ERROR_TOAST, true);
  }

  overviewResource(): HttpResourceRef<PrivacyOverview | undefined> {
    return this.http.resource<PrivacyOverview>(() => ({
      url: API.privacyOverview,
      context: this.quiet(),
    }));
  }

  retentionTermsResource(): HttpResourceRef<readonly Term[] | undefined> {
    return this.http.resource<readonly Term[]>(() => ({
      url: API.privacyRetentionTerms,
      context: this.quiet(),
    }));
  }

  /** Public terms and data contact of an organization: readable without a session. */
  publicTermsResource(slug: () => string | null): HttpResourceRef<PublicTerms | undefined> {
    return this.http.resource<PublicTerms>(() => {
      const value = slug();
      return value ? { url: API.privacyPublicTerms(value), context: this.quiet() } : undefined;
    });
  }

  myRequestsResource(
    query: () => { page: number; size: number },
  ): HttpResourceRef<Page<DataRequest> | undefined> {
    return this.http.resource<Page<DataRequest>>((): HttpResourceRequest => {
      const { page, size } = query();
      return { url: API.privacyMyRequestsPaged, params: { page, size }, context: this.quiet() };
    });
  }

  myRequest(id: string): Observable<DataRequest> {
    return this.http.get<DataRequest>(API.privacyMyRequest(id), { context: skipErrorToast() });
  }

  create(body: CreateRequestBody): Observable<DataRequest> {
    return this.http.post<DataRequest, CreateRequestBody>(API.privacyMyRequests, body, {
      context: skipErrorToast(),
    });
  }

  /** Only the person can withdraw a request; an admin rejects instead. */
  cancel(id: string, confirmation: StrongConfirmation, message?: string): Observable<DataRequest> {
    return this.http.post<DataRequest, { message?: string; confirmation: StrongConfirmation }>(
      API.privacyMyRequestCancel(id),
      { message, confirmation },
      { context: skipErrorToast() },
    );
  }

  /** The ZIP of an approved access request, available for 7 days; later or for anyone else: 404. */
  exportAccess(id: string, confirmation: StrongConfirmation): Observable<Blob> {
    return mapBlobProblem(
      this.client.post(
        API.privacyMyRequestExport(id),
        { confirmation },
        { responseType: 'blob', context: skipErrorToast() },
      ),
      this.i18n,
    );
  }

  /** Uploads the proof of a request (one PDF, JPG or PNG up to 5 MB); the id goes in the request. */
  uploadEvidence(file: File): Observable<EvidenceUploaded> {
    const body = new FormData();
    body.append('file', file, file.name);
    return this.client.post<EvidenceUploaded>(API.privacyMyEvidence, body, {
      context: skipErrorToast(),
    });
  }

  /** The same for the teaching staff, on behalf of a person of the same organization. */
  uploadStaffEvidence(file: File, userId: string): Observable<EvidenceUploaded> {
    const body = new FormData();
    body.append('file', file, file.name);
    body.append('user_id', userId);
    return this.client.post<EvidenceUploaded>(API.privacyStaffEvidence, body, {
      context: skipErrorToast(),
    });
  }

  /** Request on behalf of someone who delivered it in writing (teaching staff). */
  staffIntake(body: IntakeBody): Observable<DataRequest> {
    return this.http.post<DataRequest, IntakeBody>(API.privacyStaffIntake, body, {
      context: skipErrorToast(),
    });
  }

  /** One seeded function: the contract reads and writes them one by one. */
  objectionResource(functionCode: string): HttpResourceRef<Objection | undefined> {
    return this.http.resource<Objection>(() => ({
      url: API.privacyMyObjection(functionCode),
      context: this.quiet(),
    }));
  }

  setObjection(
    fn: string,
    active: boolean,
    confirmation: StrongConfirmation,
  ): Observable<Objection> {
    return this.http.put<Objection, { active: boolean; confirmation: StrongConfirmation }>(
      API.privacyMyObjection(fn),
      { active, confirmation },
      { context: skipErrorToast() },
    );
  }

  /** The AI transfer consent starts withdrawn until the person grants it. */
  aiConsentResource(): HttpResourceRef<AiConsent | undefined> {
    return this.http.resource<AiConsent>(() => ({
      url: API.privacyMyAiConsent,
      context: this.quiet(),
    }));
  }

  setAiConsent(granted: boolean, confirmation: StrongConfirmation): Observable<AiConsent> {
    return this.http.put<AiConsent, { granted: boolean; confirmation: StrongConfirmation }>(
      API.privacyMyAiConsent,
      { granted, confirmation },
      { context: skipErrorToast() },
    );
  }
}
