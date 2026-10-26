import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

import { type Observable, tap, throwError } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';

export interface CourseCreditCommand {
  subjectId: string;
  cohortId: string;
  studentIds: readonly string[];
  mode: 'allocation' | 'topUp';
  credits: string;
  reason: string;
}

/**
 * Limits of the credit commands in the llm-service contract (OpenAPI 4.29.0, `CreditAllocationInput`,
 * `CreditBulkAllocationInput` and `CreditTopUpInput`): credits as a positive multiple of 10 of up
 * to 13 digits, a reason of up to 500 characters and up to 500 students in one bulk allocation.
 */
export const CREDIT_COMMAND_LIMITS = { digits: 13, reason: 500, recipients: 500 } as const;

/** Positive multiple of 10, without separators nor leading zeros, of up to 13 digits. */
export function isValidCreditAllocation(value: string): boolean {
  return /^[1-9][0-9]{0,11}0(?![\s\S])/.test(value);
}

/**
 * Whether the comments fit the contract: optional (`null`) in an allocation, required in a top-up
 * (`CreditTopUpInput.reason`, minLength 1), and never over 500 characters.
 */
export function isValidCreditReason(value: string, mode: CourseCreditCommand['mode']): boolean {
  const reason = value.trim();
  return (mode === 'allocation' || !!reason) && reason.length <= CREDIT_COMMAND_LIMITS.reason;
}

/** Credit commands only. Their results never replace the authoritative credit GETs. */
@Injectable({ providedIn: 'root' })
export class CourseCreditCommandsService {
  private readonly http = inject(HttpGenericService);
  /** Retain uncertain operations across page navigation; identity is part of every key. */
  private readonly keys = new Map<string, string>();

  execute(command: CourseCreditCommand): Observable<unknown> {
    const ids = [...new Set(command.studentIds)].sort();
    if (
      !command.subjectId ||
      !command.cohortId ||
      !ids.length ||
      ids.length > CREDIT_COMMAND_LIMITS.recipients ||
      !isValidCreditAllocation(command.credits) ||
      !isValidCreditReason(command.reason, command.mode) ||
      (command.mode === 'topUp' && ids.length !== 1)
    )
      return throwError(() => new Error('Credit command unavailable or invalid'));
    const fingerprint = JSON.stringify({ ...command, studentIds: ids });
    const key = this.keys.get(fingerprint) ?? crypto.randomUUID();
    this.keys.set(fingerprint, key);
    const base = `/llm/courses/${encodeURIComponent(command.cohortId)}/ai-budget/students`;
    // Empty comments of an allocation are sent as null, which its contract admits.
    const body = { credits: command.credits, reason: command.reason.trim() || null };
    const options = {
      headers: { 'Idempotency-Key': key },
      context: new HttpContext().set(SKIP_ERROR_TOAST, true),
    };
    const request =
      command.mode === 'topUp'
        ? this.http.post(`${base}/${encodeURIComponent(ids[0])}/top-ups/credits`, body, options)
        : ids.length === 1
          ? this.http.put(`${base}/${encodeURIComponent(ids[0])}/credit-allocation`, body, options)
          : this.http.post(`${base}/bulk/credit-allocation`, { ...body, studentIds: ids }, options);
    return request.pipe(tap(() => this.keys.delete(fingerprint)));
  }
}
