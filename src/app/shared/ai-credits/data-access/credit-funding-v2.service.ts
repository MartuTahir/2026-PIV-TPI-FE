import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { type Observable, catchError, tap, throwError, timeout } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { errorCode, errorStatus } from '../../../core/http/user-error-message';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import type {
  CreditActivationInput,
  CreditAdminContributionInput,
  CreditCheckpointInput,
  CreditCommandResult,
  CreditFundingBackingInput,
  CreditFundingCancellationInput,
  CreditFundingDecisionInput,
  CreditFundingLimitInput,
  CreditFundingRequestInput,
  CreditFundingSubstitutionInput,
} from './credit-economy-v2.models';
import { creditEconomyBase } from './credit-economy-v2.service';

/** Wait for a command answer, as the V1 credit commands do; past it the outcome is unknown. */
export const CREDIT_FUNDING_TIMEOUT_MS = 30_000;

/** Longest evidence or reference the service accepts (`Checkpoint.MAX_REFERENCE_LENGTH`). */
export const CREDIT_REFERENCE_MAX_LENGTH = 200;

/** Positive exact USD with up to four decimals, the shape `amount_usd` accepts. */
export function isValidFundingAmount(value: string): boolean {
  return /^\d+(\.\d{1,4})?$/.test(value) && /[1-9]/.test(value);
}

/**
 * Zero or more exact USD with up to four decimals: a total that replaces the current one, as the
 * cohort limit and the institutional contribution take it. Zero is a valid total.
 */
export function isValidTotalAmount(value: string): boolean {
  return /^\d+(\.\d{1,4})?$/.test(value);
}

/**
 * A typed USD amount as the service writes it (dot decimal), or null when it is not one. Both
 * decimal marks are read, like the V1 budget editor: three decimals after a short nonzero integer
 * read like a thousands group (`1.500`) and are refused instead of guessed. Where the dot is the
 * decimal mark (English), only a comma can read as a thousands group.
 *
 * @param input the amount as typed.
 * @param dotIsDecimal whether the session language writes decimals with a dot.
 * @returns the amount with a dot and its own decimals, or null.
 */
export function parseUsdAmount(input: string, dotIsDecimal: boolean): string | null {
  const match = /^(\d+)(?:([.,])(\d{1,4}))?$/.exec(input.trim());
  if (!match) return null;
  const [, integer, mark, fraction] = match;
  const short = integer.replace(/^0+(?=\d)/, '');
  const groupMark = !!mark && !(dotIsDecimal && mark === '.');
  if (groupMark && fraction.length === 3 && short.length <= 3 && short !== '0') return null;
  return fraction ? `${integer}.${fraction}` : integer;
}

/** A required evidence or reference: not blank and within the service limit. */
export function isValidCreditReference(value: string): boolean {
  const reference = value.trim();
  return !!reference && reference.length <= CREDIT_REFERENCE_MAX_LENGTH;
}

/**
 * Codes that prove the command was refused and nothing was written, so the next submission is a new
 * operation. `credit_state_conflict` is not among them: it also covers a concurrent duplicate whose
 * replay with the same key returns the original result.
 */
const DEFINITIVE_CONFLICTS: readonly string[] = [
  'credit_funding_credential_unavailable',
  'credit_funding_limits_required',
  'credit_funding_limit_exhausted',
];

/**
 * Credit economy V2 commands of teachers and ADMIN. Each submission carries an `Idempotency-Key`
 * tied to its cohort, path and exact body: a retry after a lost answer reuses it, so the service
 * applies the command once; a different body gets a new key. An accepted command only means the
 * service recorded it: the screen must re-read the position, never add amounts optimistically.
 */
@Injectable({ providedIn: 'root' })
export class CreditFundingV2Service {
  private readonly http = inject(HttpGenericService);
  /** Keys of unresolved submissions, kept across navigation and dropped once the outcome is known. */
  private readonly keys = new Map<string, string>();
  /** The submission each command observable carries, so a discarded one can drop its key. */
  private readonly identities = new WeakMap<Observable<unknown>, string>();

  /** `POST /funding/requests` (teacher): ask to fund the cohort with an own personal key. */
  request(cohortId: string, input: CreditFundingRequestInput): Observable<CreditCommandResult> {
    if (
      !isValidFundingAmount(input.amountUsd) ||
      !isValidCreditReference(input.evidence) ||
      !input.credential
    )
      return invalid();
    return this.send(cohortId, '/funding/requests', { ...input, evidence: input.evidence.trim() });
  }

  /** `POST /funding/cancellations` (teacher): withdraw an own pending request. */
  cancel(cohortId: string, input: CreditFundingCancellationInput): Observable<CreditCommandResult> {
    if (!input.source || !isValidCreditReference(input.evidence)) return invalid();
    return this.send(cohortId, '/funding/cancellations', {
      ...input,
      evidence: input.evidence.trim(),
    });
  }

  /** `POST /funding/admin-contribution` (ADMIN): the new institutional total, zero included. */
  contribute(
    cohortId: string,
    input: CreditAdminContributionInput,
  ): Observable<CreditCommandResult> {
    if (!isValidTotalAmount(input.amountUsd) || !isValidCreditReference(input.evidence))
      return invalid();
    return this.send(cohortId, '/funding/admin-contribution', {
      ...input,
      evidence: input.evidence.trim(),
    });
  }

  /** `POST /funding/decisions` (ADMIN): approve or reject a pending source. */
  decide(cohortId: string, input: CreditFundingDecisionInput): Observable<CreditCommandResult> {
    if (!input.source || !isValidCreditReference(input.evidence)) return invalid();
    return this.send(cohortId, '/funding/decisions', { ...input, evidence: input.evidence.trim() });
  }

  /** `POST /funding/limits` (ADMIN). */
  setLimit(cohortId: string, input: CreditFundingLimitInput): Observable<CreditCommandResult> {
    if (
      !input.subject ||
      !isValidTotalAmount(input.amountUsd) ||
      !isValidCreditReference(input.evidence)
    )
      return invalid();
    return this.send(cohortId, '/funding/limits', { ...input, evidence: input.evidence.trim() });
  }

  /** `POST /funding/backing` (ADMIN): freeze or reactivate a source. */
  changeBacking(
    cohortId: string,
    input: CreditFundingBackingInput,
  ): Observable<CreditCommandResult> {
    // A credential replacement only travels with reactivation; the service rejects it otherwise.
    if (
      !input.source ||
      !isValidCreditReference(input.evidence) ||
      (input.credential && input.state !== 'ACTIVE')
    )
      return invalid();
    return this.send(cohortId, '/funding/backing', { ...input, evidence: input.evidence.trim() });
  }

  /** `POST /funding/substitutions` (ADMIN): institutional replacement of a source's backing. */
  substitute(
    cohortId: string,
    input: CreditFundingSubstitutionInput,
  ): Observable<CreditCommandResult> {
    if (
      !input.source ||
      !isValidFundingAmount(input.amountUsd) ||
      !isValidCreditReference(input.evidence)
    )
      return invalid();
    return this.send(cohortId, '/funding/substitutions', {
      ...input,
      evidence: input.evidence.trim(),
    });
  }

  /** `POST /economy/checkpoint` (ADMIN). */
  checkpoint(cohortId: string, input: CreditCheckpointInput): Observable<CreditCheckpointInput> {
    if (!isValidCreditReference(input.reference)) return invalid();
    return this.send(cohortId, '/economy/checkpoint', { reference: input.reference.trim() });
  }

  /** `POST /economy/activation` (ADMIN): explicit MANAGED activation after the diagnosis. */
  activate(cohortId: string, input: CreditActivationInput): Observable<CreditCommandResult> {
    const references = [
      input.checkpointReference,
      input.transitionReference,
      input.compatibilityReference,
      input.reason,
    ];
    if (
      !references.every(isValidCreditReference) ||
      !Number.isInteger(input.version) ||
      input.version < 1
    )
      return invalid();
    return this.send(cohortId, '/economy/activation', {
      checkpointReference: input.checkpointReference.trim(),
      transitionReference: input.transitionReference.trim(),
      compatibilityReference: input.compatibilityReference.trim(),
      reason: input.reason.trim(),
      version: input.version,
    });
  }

  private send<T>(cohortId: string, path: string, body: object): Observable<T> {
    if (!cohortId) return invalid();
    const identity = fingerprint(cohortId, path, body);
    const key = this.keys.get(identity) ?? crypto.randomUUID();
    this.keys.set(identity, key);
    const command = this.http
      .post<T>(creditEconomyBase(cohortId) + path, body, {
        headers: { 'Idempotency-Key': key },
        context: new HttpContext().set(SKIP_ERROR_TOAST, true),
      })
      .pipe(
        // A timeout has no status: like a network failure, the outcome is unknown and the key stays.
        timeout(CREDIT_FUNDING_TIMEOUT_MS),
        tap(() => this.keys.delete(identity)),
        catchError((error: unknown) => {
          if (isDefinitiveRejection(error)) this.keys.delete(identity);
          return throwError(() => error);
        }),
      );
    this.identities.set(command, identity);
    return command;
  }

  /**
   * Forgets the `Idempotency-Key` of a held command the person discarded: the next submission,
   * even with the same body, is a new operation with a new key, never a replay of the old one.
   *
   * @param command the observable a command method returned and the screen held.
   */
  forget(command: Observable<unknown>): void {
    const identity = this.identities.get(command);
    if (identity !== undefined) this.keys.delete(identity);
  }
}

/** Whether a failure proves nothing was applied, so the key can be forgotten. */
export function isDefinitiveRejection(error: unknown): boolean {
  const status = errorStatus(error);
  if (status === 409) return DEFINITIVE_CONFLICTS.includes(errorCode(error) ?? '');
  // A request timeout may follow an applied command: its key stays for the retry.
  return status >= 400 && status < 500 && status !== 408;
}

function fingerprint(cohortId: string, path: string, body: unknown): string {
  return JSON.stringify([cohortId, path, body]);
}

function invalid<T>(): Observable<T> {
  return throwError(() => new Error('Credit funding command unavailable or invalid'));
}
