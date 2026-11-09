import { HttpErrorResponse } from '@angular/common/http';

/** Freeze states the engine answers with a 409 body that is not a problem document. */
const REFUSED_FREEZE_STATUSES: ReadonlySet<string> = new Set(['REJECTED', 'SUPERSEDED']);

/**
 * The practical service refused to freeze the draft (for example its composition is not publishable). The
 * engine answers 409 with `{ status, diagnostics }`, which is not a problem document, so without this error the
 * refusal reads as a generic invalid-state conflict. Only stable diagnostic codes are kept; they are for
 * logs and support, never shown to the teacher.
 */
export class PublicationFreezeRejectedError extends Error {
  constructor(
    readonly freezeStatus: string,
    readonly diagnostics: readonly string[],
  ) {
    super(`The publication freeze was refused (${freezeStatus})`);
    this.name = 'PublicationFreezeRejectedError';
  }

  /** The refusal carried by a failed freeze request, or null when the failure is something else. */
  static from(error: unknown): PublicationFreezeRejectedError | null {
    if (!(error instanceof HttpErrorResponse) || error.status !== 409) return null;
    const body: unknown = error.error;
    if (!body || typeof body !== 'object') return null;
    const record = body as Record<string, unknown>;
    const status = record['status'];
    if (typeof status !== 'string' || !REFUSED_FREEZE_STATUSES.has(status)) return null;
    const diagnostics = Array.isArray(record['diagnostics'])
      ? record['diagnostics'].filter((item): item is string => typeof item === 'string')
      : [];
    return new PublicationFreezeRejectedError(status, diagnostics);
  }
}
