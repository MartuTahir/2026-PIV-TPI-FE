import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericButton, GenericCallout, type GenericCalloutTone } from '@2026-p4-fe/ui';

import { AdminNotification } from '../data-access/error-api.model';

const TONE_BY_TYPE: Readonly<Record<AdminNotification['type'], GenericCalloutTone>> = {
  error: 'danger',
  warning: 'warning',
  success: 'success',
  info: 'info',
};

/**
 * Presentational banner rendering administrative notifications with institutional styling.
 * Receives notifications via input and emits the dismissed notification id; it holds no state.
 */
@Component({
  selector: 'app-admin-error-banner',
  standalone: true,
  imports: [GenericCallout, GenericButton],
  template: `
    <div
      class="admin-error-banner"
      aria-live="polite"
      role="region"
      aria-label="Notificaciones administrativas"
    >
      @for (item of notifications(); track item.id) {
        <generic-callout [tone]="toneByType[item.type]" [title]="item.title">
          <div class="banner-body">
            <p class="banner-message">{{ item.message }}</p>
            <generic-button
              variant="ghost"
              size="sm"
              type="button"
              class="banner-dismiss"
              (click)="dismissed.emit(item.id)"
              [attr.aria-label]="'Descartar ' + item.title"
            >
              Descartar
            </generic-button>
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
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminErrorBannerComponent {
  readonly notifications = input.required<readonly AdminNotification[]>();
  readonly dismissed = output<string>();

  readonly toneByType = TONE_BY_TYPE;
}
