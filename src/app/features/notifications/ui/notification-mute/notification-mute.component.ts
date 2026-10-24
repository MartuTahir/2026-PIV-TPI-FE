import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';

import { GenericIconButton } from '@2026-p4-fe/ui';

import { I18nPort } from '../../../../core/i18n';
import { NotificationMuteService } from '../../data-access/notification-mute.service';

/**
 * Megaphone beside a notification title. Pressed, it is crossed out and that
 * category no longer plays its arrival sound.
 */
@Component({
  selector: 'app-notification-mute',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [GenericIconButton],
  template: `
    <button
      genericIconButton
      type="button"
      class="mute"
      [class.is-muted]="muted()"
      [attr.aria-pressed]="muted()"
      [attr.aria-label]="label()"
      (click)="toggle($event)"
    >
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
        <path
          fill="currentColor"
          d="M3 9.5v5h3.2L12 19.2V4.8L6.2 9.5H3zm11.2 2.5a3.2 3.2 0 0 0-1.7-2.8v5.6a3.2 3.2 0 0 0 1.7-2.8z"
        />
        @if (muted()) {
          <path
            d="M5 19.5 19.5 5"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="round"
          />
        }
      </svg>
    </button>
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
    }

    .mute {
      display: inline-grid;
      place-items: center;
      width: 1.75rem;
      height: 1.75rem;
      padding: 0;
      border: 0;
      border-radius: var(--radius-control);
      background: transparent;
      color: var(--tpi-text-secondary);
      cursor: pointer;
    }

    .mute:hover,
    .mute:focus-visible {
      color: var(--tpi-text);
      background: color-mix(in srgb, var(--tpi-text) 8%, transparent);
    }

    .mute:focus-visible {
      outline: 2px solid var(--tpi-primary);
      outline-offset: 2px;
    }

    .mute.is-muted {
      color: var(--tpi-text-secondary);
    }
  `,
})
export class NotificationMuteComponent {
  private readonly mute = inject(NotificationMuteService);
  private readonly i18n = inject(I18nPort);

  /** Category code of the notice or of the preference row. */
  readonly category = input<string | null>(null);

  protected muted(): boolean {
    return this.mute.isMuted(this.category());
  }

  protected label(): string {
    const key = this.muted()
      ? 'notifications.mute.unmute'
      : 'notifications.mute.mute';
    return this.i18n.t(key);
  }

  protected toggle(event: Event): void {
    event.stopPropagation();
    event.preventDefault();
    this.mute.toggle(this.category());
  }
}
