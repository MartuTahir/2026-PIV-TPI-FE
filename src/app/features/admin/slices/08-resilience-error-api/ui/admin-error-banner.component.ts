import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { GenericCallout, type GenericCalloutTone } from '@2026-p4-fe/ui';

import { AdminNotification } from '../data-access/error-api.model';

const TONE_BY_TYPE: Readonly<Record<AdminNotification['type'], GenericCalloutTone>> = {
  error: 'red',
  warning: 'gold',
  success: 'green',
  info: 'neutral',
};

/**
 * Presentational banner rendering administrative notifications with institutional styling.
 * Receives notifications via input and emits the dismissed notification id; it holds no state.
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
        <generic-callout [tone]="toneByType[item.type]" [title]="item.title">
          <div class="banner-body">
            <p class="banner-message">{{ item.message }}</p>
            <button
              type="button"
              class="banner-dismiss"
              (click)="dismissed.emit(item.id)"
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
  readonly notifications = input.required<readonly AdminNotification[]>();
  readonly dismissed = output<string>();

  readonly toneByType = TONE_BY_TYPE;
}
