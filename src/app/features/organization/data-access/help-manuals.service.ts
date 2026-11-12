import { HttpResourceRef } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { API } from '../../../core/config/api.config';
import { HttpGenericService, skipErrorToast } from '../../../core/http';
import {
  HelpManual,
  HelpManualDto,
  toHelpManual,
  UploadHelpManualRequest,
} from './help-manuals.models';

/**
 * The help manuals of the chatbot: one PDF per audience in a global catalog.
 * Every request goes through the gateway (`environment.apiUrl`) under `/api/llm/v1/help`.
 *
 * Reads and mutations are silent (`skipErrorToast`): the screen shows each failure itself (the
 * error state of the list or the error mapped in the upload dialog), so the interceptor must
 * not toast what the operator already sees.
 */
@Injectable({ providedIn: 'root' })
export class HelpManualsService {
  private readonly http = inject(HttpGenericService);

  /** Manuals of the global catalog, one per audience. Read again after every change. */
  manuals(): HttpResourceRef<HelpManual[] | undefined> {
    return this.http.resource<HelpManual[]>(
      () => ({
        url: API.helpManuals,
        context: skipErrorToast(),
      }),
      { parse: raw => (raw as HelpManualDto[]).map(toHelpManual) },
    );
  }

  /** Uploads a new version (multipart: `file` + `audience`). The backend indexes and activates it. */
  upload(request: UploadHelpManualRequest): Observable<HelpManual> {
    const body = new FormData();
    body.append('file', request.file);
    body.append('audience', request.audience);
    return this.http
      .post<HelpManualDto, FormData>(API.helpManuals, body, { context: skipErrorToast() })
      .pipe(map(toHelpManual));
  }

  /**
   * The original PDF of a manual, in any state. Requested as a `blob` through the HTTP client
   * (it carries the gateway session, which a browser navigation does not send) and shown through
   * an object URL. Silent: the preview shows its own failure.
   */
  file(id: string): Observable<Blob> {
    return this.http.getBlob(API.helpManualFile(id), { context: skipErrorToast() });
  }

  /** Discards a `FAILED` attempt. An active manual is not deleted: the backend answers 409. */
  discard(id: string): Observable<void> {
    return this.http.delete<void>(API.helpManual(id), { context: skipErrorToast() });
  }
}
