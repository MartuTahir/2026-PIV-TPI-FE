import { HttpContext } from '@angular/common/http';
import { Injectable, InjectionToken, inject } from '@angular/core';

import { type Observable, tap, throwError } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';

/** Enable only after the credit-writing backend is merged AND deployed. */
export const COURSE_CREDIT_WRITES_ENABLED = new InjectionToken<boolean>(
  'COURSE_CREDIT_WRITES_ENABLED',
  { providedIn: 'root', factory: (): boolean => false },
);

export interface CourseCreditCommand {
  subjectId: string;
  cohortId: string;
  studentIds: readonly string[];
  mode: 'allocation' | 'topUp';
  credits: string;
  reason: string;
}

/** Canonical backend input: positive integer, multiple of ten, never rounded or converted. */
export function isValidCreditAllocation(value: string): boolean {
  return /^[1-9]\d*0$/.test(value) && value.endsWith('0');
}

/** Credit commands only. Their results never replace the authoritative credit GETs. */
@Injectable({ providedIn: 'root' })
export class CourseCreditCommandsService {
  private readonly http = inject(HttpGenericService);
  readonly enabled = inject(COURSE_CREDIT_WRITES_ENABLED);
  /** Retain uncertain operations across page navigation; identity is part of every key. */
  private readonly keys = new Map<string, string>();

  execute(command: CourseCreditCommand): Observable<unknown> {
    const ids = [...new Set(command.studentIds)].sort();
    if (
      !this.enabled ||
      !command.subjectId ||
      !command.cohortId ||
      !ids.length ||
      !isValidCreditAllocation(command.credits) ||
      !command.reason.trim() ||
      (command.mode === 'topUp' && ids.length !== 1)
    )
      return throwError(() => new Error('Credit command unavailable or invalid'));
    const fingerprint = JSON.stringify({ ...command, studentIds: ids });
    const key = this.keys.get(fingerprint) ?? crypto.randomUUID();
    this.keys.set(fingerprint, key);
    const base = `/llm/courses/${encodeURIComponent(command.cohortId)}/ai-budget/students`;
    const body = { credits: command.credits, reason: command.reason };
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
