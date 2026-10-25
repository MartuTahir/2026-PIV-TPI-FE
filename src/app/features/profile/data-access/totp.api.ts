import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { API } from '../../../core/config/api.config';
import { HttpGenericService } from '../../../core/http/http-generic.service';

/** Where the signed-in person stands with the authenticator app. */
export interface TotpStatus {
  enabled: boolean;
  /** A setup was started and is waiting for its first code. */
  pending: boolean;
  recoveryCodesRemaining: number;
}

/** What the person needs to add the account to the app. */
export interface TotpSetup {
  /** The shared key, to type into the app by hand. */
  secret: string;
  /** The `otpauth://` link a QR code would carry. */
  otpauthUri: string;
}

export interface RecoveryCodes {
  recoveryCodes: string[];
}

/** Authenticator-app calls. The card does not use this; the panel does. */
@Injectable({ providedIn: 'root' })
export class TotpApi {
  private readonly http = inject(HttpGenericService);

  status(): Observable<TotpStatus> {
    return this.http.get<TotpStatus>(API.totp);
  }

  /** Starts (or restarts) the enrolment. The password proves it is the owner at the keyboard. */
  setup(password: string): Observable<TotpSetup> {
    return this.http.post<TotpSetup>(`${API.totp}/setup`, { password });
  }

  /** The first code from the app turns TOTP on and returns the recovery codes, once. */
  confirm(code: string): Observable<RecoveryCodes> {
    return this.http.post<RecoveryCodes>(`${API.totp}/confirm`, { code });
  }

  /** Needs the password and a current code. DELETE carries a body here, so it goes through `deleteWithBody`. */
  disable(password: string, code: string): Observable<void> {
    return this.http.deleteWithBody<void>(API.totp, { password, code });
  }

  /** Replaces all the recovery codes; the old ones stop working. Needs a code from the app. */
  regenerateRecoveryCodes(code: string): Observable<RecoveryCodes> {
    return this.http.post<RecoveryCodes>(`${API.totp}/recovery-codes`, { code });
  }
}
