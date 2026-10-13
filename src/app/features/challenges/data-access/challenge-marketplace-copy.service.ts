import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { SKIP_ERROR_TOAST } from '../../../core/interceptors/auth.interceptor';
import { CopyOperation } from '../types/challenge-marketplace-copy';

/**
 * Data access for copying a shared challenge (G09-HU46, slice F3, Tema 03 - Motor).
 *
 * Every request carries a client-generated `Idempotency-Key`: repeating one
 * logical attempt reuses its key, while a deliberate new attempt generates a
 * fresh one. The engine answers 201/202/200 with the operation state.
 */
@Injectable({ providedIn: 'root' })
export class ChallengeMarketplaceCopyService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * Requests a copy of a shared challenge.
   *
   * @param challengeId shared origin challenge
   * @param sharingId active publication of the origin
   * @param idempotencyKey client-generated key of this logical attempt
   * @return operation state; pending while the remote outcome stays unknown
   */
  requestCopy(
    challengeId: string,
    sharingId: string,
    idempotencyKey: string,
  ): Observable<CopyOperation> {
    return this.httpService.post<CopyOperation>(
      `/engine-challenge/challenges/marketplace/${challengeId}/copy`,
      { sharingId },
      { headers: { 'Idempotency-Key': idempotencyKey }, context: inlineErrors() },
    );
  }

  /**
   * Polls the state of an accepted operation until it reaches a terminal state.
   *
   * @param operationId identity returned by the copy request
   * @return current operation state
   */
  getOperation(operationId: string): Observable<CopyOperation> {
    return this.httpService.get<CopyOperation>(
      `/engine-challenge/challenges/copy-operations/${operationId}`,
      { context: inlineErrors() },
    );
  }
}

/**
 * The marketplace page shows every copy failure on the card and retries the transient ones,
 * so the global toast would repeat it on each retry.
 */
function inlineErrors(): HttpContext {
  return new HttpContext().set(SKIP_ERROR_TOAST, true);
}
