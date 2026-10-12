import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { SocialNetwork } from '../../data-access/profile-details.models';

/** Feature-specific mark for a social profile row. */
@Component({
  selector: 'app-social-network-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      class="mark"
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      @switch (network()) {
        @case ('linkedin') {
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <path d="M8 11v5" />
          <path d="M8 8h.01" />
          <path d="M12 16v-3a2 2 0 0 1 4 0v3" />
          <path d="M12 11v5" />
        }
        @case ('github') {
          <path d="M9 19c-4 1.5-4-2.5-6-3" />
          <path
            d="M15 21v-3.5a2.5 2.5 0 0 0-.7-1.9c2.4-.3 4.7-1.2 4.7-5.3a4 4 0 0 0-1.1-2.8 3.7 3.7 0 0 0-.1-2.7s-.9-.3-2.8 1.1a9.7 9.7 0 0 0-5 0C7.1 4.5 6.2 4.8 6.2 4.8a3.7 3.7 0 0 0-.1 2.7 4 4 0 0 0-1.1 2.8c0 4.1 2.3 5 4.7 5.3a2.5 2.5 0 0 0-.7 1.9V21"
          />
        }
        @case ('instagram') {
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.5" cy="6.5" r="0.8" fill="currentColor" stroke="none" />
        }
        @case ('discord') {
          <path d="M8 9c2-1 6-1 8 0" />
          <path d="M8 15c2 1 6 1 8 0" />
          <path d="M9 9.5 7.5 6" />
          <path d="M15 9.5 16.5 6" />
          <circle cx="9.5" cy="12" r="0.8" fill="currentColor" stroke="none" />
          <circle cx="14.5" cy="12" r="0.8" fill="currentColor" stroke="none" />
        }
        @default {
          <path d="M10 13a5 5 0 0 0 7.1.1l1.4-1.4a5 5 0 0 0-7.1-7.1l-.8.8" />
          <path d="M14 11a5 5 0 0 0-7.1-.1L5.5 12.3a5 5 0 0 0 7.1 7.1l.8-.8" />
        }
      }
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
      flex-shrink: 0;
    }

    .mark {
      width: 1.125rem;
      height: 1.125rem;
    }
  `,
})
export class SocialNetworkIconComponent {
  readonly network = input.required<SocialNetwork>();
}
