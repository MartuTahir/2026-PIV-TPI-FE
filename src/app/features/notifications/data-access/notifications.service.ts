import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { HttpGenericService } from '../../../core/http';

/**
 * Example data-access service for the Notifications feature.
 *
 * This is intentionally a minimal scaffolding example. Replace the
 * placeholder endpoint and add real typed models once the actual API
 * contract for this feature is defined.
 */
@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * Example reactive query using httpResource. Replace '/v1/notifications'
   * with the real endpoint when it exists.
   */
  readonly items = this.httpService.resource<unknown[]>(() => '/v1/notifications');

  /**
   * Example imperative mutation. Replace with the real endpoint/payload
   * type once the API contract is defined.
   */
  exampleCreate(payload: unknown): Observable<unknown> {
    return this.httpService.post('/v1/notifications', payload);
  }
}
