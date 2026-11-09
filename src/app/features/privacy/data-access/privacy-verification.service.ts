import { Injectable, inject } from '@angular/core';

import { Observable, catchError, map, throwError } from 'rxjs';

import { AuthService } from '../../../core/auth/auth.service';
import { isLoginChallenge, type SecondFactorMethod } from '../../../core/models/auth.model';
import { ApiError } from '../../../core/models/problem-details.model';

/** How the code of the second step reaches the person. */
export interface CodeDelivery {
  /** `EMAIL`: the code was mailed. `TOTP`: nothing was mailed, the app of the person has it. */
  readonly method: SecondFactorMethod;
  /** Where the e-mail went, masked; null with an authenticator app. */
  readonly maskedEmail: string | null;
}

export type CodeRequestFailure =
  'wrongPassword' | 'tooManyAttempts' | 'notSent' | 'noAccount' | 'generic';

/** Why asking for the code failed, in terms the dialog can tell. */
export class CodeRequestError extends Error {
  constructor(readonly reason: CodeRequestFailure) {
    super(reason);
  }
}

/** Minutes a verification code lasts. */
export const CODE_LIFETIME_MINUTES = 5;

/**
 * Asks for the verification code of a strong confirmation. The code is the one of the login second
 * step: the password step with `forceChallenge` mails a 6-digit code (or tells the person to use the
 * app when they have TOTP), and the privacy endpoints then verify it. The auth service picks the
 * organization or the platform contract from the screen the person is on.
 */
@Injectable({ providedIn: 'root' })
export class PrivacyVerificationService {
  private readonly auth = inject(AuthService);

  request(password: string): Observable<CodeDelivery> {
    const email = this.auth.currentUser()?.email;
    if (!email) return throwError(() => new CodeRequestError('noAccount'));
    return this.auth.login({ email, password, forceChallenge: true }).pipe(
      map(response => {
        // A session instead of a challenge means no code was issued: never ask for one.
        if (!isLoginChallenge(response)) throw new CodeRequestError('notSent');
        return {
          method: response.secondFactor ?? 'EMAIL',
          maskedEmail: response.maskedEmail ?? null,
        } satisfies CodeDelivery;
      }),
      catchError((error: unknown) => throwError(() => toFailure(error))),
    );
  }
}

function toFailure(error: unknown): CodeRequestError {
  if (error instanceof CodeRequestError) return error;
  if (error instanceof ApiError) {
    if (error.slug === 'invalid-credentials') return new CodeRequestError('wrongPassword');
    if (error.slug === 'too-many-attempts') return new CodeRequestError('tooManyAttempts');
    if (error.slug === 'not-authenticated') return new CodeRequestError('noAccount');
  }
  return new CodeRequestError('generic');
}
