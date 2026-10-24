import { HttpResourceRef } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { Observable, catchError, map, throwError } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';

import { AssessmentSessionStatus, MacChip, PairingCode } from './assessment-pairing.models';
import { LaunchRuntime } from './launch-runtime';
import { PRACTICAL_CHALLENGE_API_PATH } from './practical-challenges.service';
import {
  WriteHttpError,
  WriteHttpErrorDetails,
  WriteHttpResponseError,
  toWriteHttpError,
} from './write-http-error';

/**
 * Builds the endpoint that issues a one-time pairing code for an attempt (SES-001).
 * @param attemptId attempt identifier
 * @returns the pairing codes endpoint
 */
export const pairingCodesEndpoint = (attemptId: string): string =>
  `${PRACTICAL_CHALLENGE_API_PATH}/assessment/attempts/${encodeURIComponent(attemptId)}/pairing-codes`;

/**
 * Builds the endpoint that reads the desktop session status of an attempt (SWF-005).
 * @param attemptId attempt identifier
 * @returns the session status endpoint
 */
export const sessionStatusEndpoint = (attemptId: string): string =>
  `${PRACTICAL_CHALLENGE_API_PATH}/assessment/attempts/${encodeURIComponent(attemptId)}/session-status`;

/**
 * Endpoint that answers the one-line command installing the macOS app. It is public and needs no
 * pairing code, so the page can show the install step before the student asks for one.
 */
export const vmInstallCommandEndpoint = `${PRACTICAL_CHALLENGE_API_PATH}/public/assessment/launch/install-command`;

/**
 * Failure of a pairing call. Carries the HTTP status and the problem type, so the page explains
 * it by `type` (CON-600) and never by the backend's message.
 */
export class AssessmentPairingError extends WriteHttpError {
  constructor(status: number, message: string, details?: WriteHttpErrorDetails) {
    super(status, message, details);
    this.name = 'AssessmentPairingError';
  }
}

/**
 * Pairing between the web and the desktop assessment app (G05-HU-57, SWF-003 to SWF-005):
 * requests the one-time code of an attempt and reads the status of its desktop session. The
 * student identity comes from the session cookie through the gateway; nothing here sends it.
 */
@Injectable({ providedIn: 'root' })
export class AssessmentPairingService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * Requests a new pairing code for the attempt. A new code invalidates the previous one.
   * @param attemptId attempt identifier
   * @param runtime desktop app the code opens: `container` (default) or `vm`
   * @returns the code, its expiry and the launch link
   */
  requestCode(attemptId: string, runtime: LaunchRuntime = 'container'): Observable<PairingCode> {
    const path = pairingCodesEndpoint(attemptId);
    // The container answer is the original one, so it is asked for without the parameter.
    const url = runtime === 'vm' ? `${path}?runtime=vm` : path;
    return this.httpService.post<PairingCode>(url, {}).pipe(
      catchError(error => throwError(() => this.toError(error, `POST ${path}`))),
      map(code => {
        if (!code?.code || !code.expiresAt || !code.launchUri) {
          throw new WriteHttpResponseError('empty-body', `POST ${path}`);
        }
        return code;
      }),
    );
  }

  /**
   * The one-line command that installs the macOS app of one kind of Mac (`curl -fsSL ... | sh`), as
   * a resource. Installing takes minutes and a pairing code lasts five, so the page shows it without
   * asking for a code. Its installer stops on the other kind of Mac. It must be created in an
   * injection context, like any `httpResource`.
   * @param chip kind of Mac the command is for
   * @returns the command resource: empty while the app is not published for that chip
   */
  vmInstallCommandResource(chip: MacChip): HttpResourceRef<string | undefined> {
    return this.httpService.textResource(() => `${vmInstallCommandEndpoint}?chip=${chip}`);
  }

  /**
   * Desktop session status of an attempt, as a resource. It reads again whenever the attempt
   * changes, and `reload()` reads it again on demand, cancelling a read still in flight. It must
   * be created in an injection context, like any `httpResource`.
   * @param attemptId attempt to read, or undefined to read nothing
   * @returns the status resource; a failed read leaves it in the error state
   */
  sessionStatusResource(
    attemptId: () => string | undefined,
  ): HttpResourceRef<AssessmentSessionStatus | undefined> {
    return this.httpService.resource<AssessmentSessionStatus>(() => {
      const id = attemptId();
      return id === undefined ? undefined : sessionStatusEndpoint(id);
    });
  }

  private toError(
    error: unknown,
    operation: string,
  ): AssessmentPairingError | WriteHttpResponseError {
    return toWriteHttpError(
      error,
      operation,
      (status, message, details) => new AssessmentPairingError(status, message, details),
    );
  }
}
