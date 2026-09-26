import { Injectable, inject } from '@angular/core';

import { HttpGenericService } from '../../../core/http';
import { NotificationTrigger } from './notification-trigger.models';

/**
 * Service responsible for interacting with the backend Notification Trigger Catalog API.
 * Provides a declarative Signal-based resource for fetching catalog entries.
 */
@Injectable({ providedIn: 'root' })
export class NotificationTriggerService {
  private readonly httpService = inject(HttpGenericService);

  /**
   * Reactive query resource for loading the trigger catalog.
   * Endpoint: GET /api/admin/notification-triggers
   */
  readonly triggersResource = this.httpService.resource<NotificationTrigger[]>(
    () => '/admin/notification-triggers',
  );

  /**
   * Refreshes the triggers resource from the backend without a full browser reload.
   */
  reload(): void {
    this.triggersResource.reload();
  }
}
