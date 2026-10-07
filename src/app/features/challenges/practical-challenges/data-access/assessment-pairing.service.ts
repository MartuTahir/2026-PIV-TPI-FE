import { Injectable, inject } from '@angular/core';

import { Observable, catchError, map, throwError } from 'rxjs';

import { HttpGenericService } from '../../../../core/http';

import { AssessmentSessionStatus, PairingCode } from './assessment-pairing.models';
import { PRACTICAL_CHALLENGE_API_PATH } from './practical-challenges.service';
import {
  WriteHttpError,
  WriteHttpErrorDetails,
  WriteHttpResponseError,
  toWriteHttpError,
} from './write-http-error';

/**
 * Builds the endpoint that issues a one-time pairing code for an attempt (SES-001).
 * @param intentoId attempt identifier
 * @returns the pairing codes endpoint
 */
export const pairingCodesEndpoint = (intentoId: string): string =>
  `${PRACTICAL_CHALLENGE_API_PATH}/assessment/attempts/${encodeURIComponent(intentoId)}/pairing-codes`;

/**
 * Builds the endpoint that reads the desktop session status of an attempt (SWF-005).
 * @param intentoId attempt identifier
 * @returns the session status endpoint
 */
export const sessionStatusEndpoint = (intentoId: string): string =>
  `${PRACTICAL_CHALLENGE_API_PATH}/assessment/attempts/${encodeURIComponent(intentoId)}/session-status`;

/** Scheme and host of the only link the page ever navigates to (CON-205). */
export const PAIRING_LINK_PREFIX = 'tpi-assessment://pair?code=';

/**
 * Tells whether a launch link is a desktop pairing link. The backend builds it; the page checks
 * it anyway before navigating, so a wrong value can never send the browser anywhere else.
 * @param launchUri link returned with the pairing code
 * @returns true when it is a `tpi-assessment://pair?code=` link
 */
export function isPairingLink(launchUri: string): boolean {
  return (
    launchUri.startsWith(PAIRING_LINK_PREFIX) &&
    /^[A-Z0-9-]{4,20}$/.test(launchUri.slice(PAIRING_LINK_PREFIX.length))
  );
}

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
   * @param intentoId attempt identifier
   * @returns the code, its expiry and the launch link
   */
  requestCode(intentoId: string): Observable<PairingCode> {
    const path = pairingCodesEndpoint(intentoId);
    return this.httpService.post<PairingCode>(path, {}).pipe(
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
   * Reads the desktop session status of the attempt.
   * @param intentoId attempt identifier
   * @returns the current status
   */
  sessionStatus(intentoId: string): Observable<AssessmentSessionStatus> {
    const path = sessionStatusEndpoint(intentoId);
    return this.httpService
      .get<AssessmentSessionStatus>(path)
      .pipe(catchError(error => throwError(() => this.toError(error, `GET ${path}`))));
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
