import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../../core/config/api.config';
import { HttpGenericService } from '../../../core/http/http-generic.service';

export type SecondaryEmailResult = 'code_required' | 'unchanged' | 'verification_resent';

/** Backup-email calls. The card does not use this; the panel does. */
@Injectable({ providedIn: 'root' })
export class SecondaryEmailApi {
  private readonly http = inject(HttpGenericService);

  /** `acceptGoogleUnlink` is sent only when true: it says the person accepted that Google is unlinked. */
  request(email: string, acceptGoogleUnlink = false): Observable<{ result: SecondaryEmailResult }> {
    const body = acceptGoogleUnlink ? { email, acceptGoogleUnlink: true } : { email };
    return this.http.post<{ result: SecondaryEmailResult }>(API.secondaryEmail, body);
  }

  confirm(email: string, code: string): Observable<void> {
    return this.http.post<void>(`${API.secondaryEmail}/confirm`, { email, code });
  }

  resend(): Observable<void> {
    return this.http.post<void>(`${API.secondaryEmail}/resend`, {});
  }

  remove(): Observable<void> {
    return this.http.delete<void>(API.secondaryEmail);
  }
}
