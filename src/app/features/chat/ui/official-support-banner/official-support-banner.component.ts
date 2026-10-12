import { ChangeDetectionStrategy, Component } from '@angular/core';

import { TPipe } from '../../../../core/i18n';

/**
 * Official banner shown to the receiver of an admin support conversation
 * (HU3/5 T08). It is an assertive live region (`role="alert"`), so screen
 * readers announce the institutional origin as soon as the room opens, and it
 * never relies on colour alone.
 */
@Component({
  selector: 'app-official-support-banner',
  standalone: true,
  imports: [TPipe],
  template: `
    <div class="support-banner" role="alert">
      <span class="support-banner__label">{{ 'chat.adminSupport.bannerLabel' | t }}</span>
      <p class="support-banner__message">{{ 'chat.adminSupport.bannerMessage' | t }}</p>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .support-banner {
      display: grid;
      gap: 0.25rem;
      padding: 0.75rem 1rem;
      border: 1px solid var(--tpi-warning, #b45309);
      border-radius: var(--radius-control, 0.375rem);
      background: var(--tpi-surface, #fff);
      color: var(--tpi-text, #1a1a2e);
    }

    .support-banner__label {
      font-size: 0.75rem;
      font-weight: 700;
      letter-spacing: 0.02em;
      text-transform: uppercase;
      color: var(--tpi-warning, #b45309);
    }

    .support-banner__message {
      margin: 0;
      overflow-wrap: anywhere;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OfficialSupportBannerComponent {}
