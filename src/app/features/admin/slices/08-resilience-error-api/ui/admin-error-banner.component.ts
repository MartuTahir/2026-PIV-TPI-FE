import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { GenericCallout, type GenericCalloutTone } from '@2026-p4-fe/ui';

import { AdminErrorNotificationService } from '../data-access/admin-error-notification.service';
import { AdminNotification } from '../data-access/error-api.model';

/**
 * Presentational banner rendering active administrative notifications with institutional styling.
 * Maps backoffice error, warning, success, and info states to GenericCallout tones.
 */
@Component({
  selector: 'app-admin-error-banner',
  standalone: true,
  imports: [GenericCallout],
  templateUrl: './admin-error-banner.component.html',
  styleUrl: './admin-error-banner.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminErrorBannerComponent {
  private readonly notificationService = inject(AdminErrorNotificationService);

  readonly notifications = this.notificationService.notifications;

  /**
   * Maps notification types to GenericCallout tone values.
   */
  resolveTone(type: AdminNotification['type']): GenericCalloutTone {
    switch (type) {
      case 'error':
        return 'red';
      case 'warning':
        return 'gold';
      case 'success':
        return 'green';
      case 'info':
      default:
        return 'neutral';
    }
  }

  /**
   * Dismisses an individual notification by ID.
   */
  dismiss(id: string): void {
    this.notificationService.dismiss(id);
  }
}
