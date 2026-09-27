import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { AdminNotificationCenterComponent } from './admin-notification-center.component';

/**
 * Layout for the Backoffice (Tema 12) admin routes: renders the ErrorApi notifications
 * captured by `adminErrorInterceptor` above whichever Backoffice screen is active.
 */
@Component({
  selector: 'app-backoffice-shell',
  standalone: true,
  imports: [RouterOutlet, AdminNotificationCenterComponent],
  template: `
    <app-admin-notification-center />
    <router-outlet />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BackofficeShellComponent {}
