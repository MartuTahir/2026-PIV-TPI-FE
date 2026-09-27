import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { Challenge } from '../types/challenge-response';

/**
 * Example data-access service for the Challenges feature.
 *
 * This is intentionally a minimal scaffolding example. Replace the
 * placeholder endpoint and add real typed models once the actual API
 * contract for this feature is defined.
 */
@Injectable({ providedIn: 'root' })
export class ChallengesService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * Example reactive query using httpResource. Replace '/v1/challenges'
   * with the real endpoint when it exists.
   */
  readonly items = this.httpService.resource<Challenge[]>(() => '/v1/challenges');

  /**
   * Example imperative mutation. Replace with the real endpoint/payload
   * type once the API contract is defined.
   */
  exampleCreate(payload: unknown): Observable<unknown> {
    return this.httpService.post('/v1/challenges', payload);
  }
}
