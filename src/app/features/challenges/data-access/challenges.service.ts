import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http';
import { ChallengeResponse } from '../types/challenge-response';

/**
 * Data-access service for the Challenges feature.
 */
@Injectable({ providedIn: 'root' })
export class ChallengesService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * Reactive query for the paginated challenges list using httpResource.
   */
  readonly items = this.httpService.resource<ChallengeResponse>(() => '/v1/challenges');

  /**
   * Imperative mutation for creating a challenge.
   */
  exampleCreate(payload: unknown): Observable<unknown> {
    return this.httpService.post('/v1/challenges', payload);
  }
}
