import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../../core/config/api.config';
import { HttpGenericService } from '../../../core/http/http-generic.service';

/** The only answer to a link request: the code went to the institutional mailbox. */
export interface GoogleLinkResponse {
  result: 'code_required';
}

/** Google account calls of the signed-in person. The card does not use this; the panel does. */
@Injectable({ providedIn: 'root' })
export class GoogleLinkApi {
  private readonly http = inject(HttpGenericService);

  /** Asks to link; nothing is saved until the institutional code is confirmed. */
  request(credential: string, acceptReplacement: boolean): Observable<GoogleLinkResponse> {
    return this.http.post<GoogleLinkResponse>(API.googleLink, { credential, acceptReplacement });
  }

  confirm(code: string): Observable<void> {
    return this.http.post<void>(`${API.googleLink}/confirm`, { code });
  }

  unlink(): Observable<void> {
    return this.http.delete<void>(API.googleLink);
  }
}
