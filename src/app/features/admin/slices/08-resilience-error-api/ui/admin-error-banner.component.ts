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
  template: `
    <div
      class="admin-error-banner"
      aria-live="polite"
      role="region"
      aria-label="Administrative Notifications"
    >
      @for (item of notifications(); track item.id) {
        <generic-callout [tone]="resolveTone(item.type)" [title]="item.title">
          <div class="banner-body">
            <p class="banner-message">{{ item.message }}</p>
            <button
              type="button"
              class="banner-dismiss"
              (click)="dismiss(item.id)"
              [attr.aria-label]="'Dismiss ' + item.title"
            >
              Dismiss
            </button>
          </div>
        </generic-callout>
      }
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .admin-error-banner {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        margin-bottom: 1rem;
      }

      .banner-body {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
      }

      .banner-message {
        margin: 0;
        font-size: 0.875rem;
        line-height: 1.4;
        overflow-wrap: break-word;
      }

      .banner-dismiss {
        flex-shrink: 0;
        background: transparent;
        border: 1px solid currentcolor;
        border-radius: 4px;
        padding: 0.25rem 0.6rem;
        font-size: 0.75rem;
        font-weight: 600;
        cursor: pointer;
        color: inherit;
        transition: opacity 0.15s ease;
      }

      .banner-dismiss:hover {
        opacity: 0.8;
      }

      .banner-dismiss:focus-visible {
        outline: 2px solid currentcolor;
        outline-offset: 2px;
      }
    `,
  ],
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
