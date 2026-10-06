import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { TPipe } from '../../i18n';
import { NavItem } from '../navigation/navigation';

/** Bottom tab bar that replaces the rail on small screens (≤ 820px). */
@Component({
  selector: 'app-bottom-nav',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav class="bottom-nav" [attr.aria-label]="'navbar.mainNav' | t">
      @for (item of items(); track item.path) {
        <a
          class="item"
          [routerLink]="item.path"
          routerLinkActive
          ariaCurrentWhenActive="page"
          [routerLinkActiveOptions]="{ exact: item.exact ?? false }"
        >
          <svg class="tpi-icon" aria-hidden="true" focusable="false">
            <use [attr.href]="'#nav-' + item.icon" />
          </svg>
          <span>{{ item.labelKey | t }}</span>
        </a>
      }
    </nav>
  `,
  styles: `
    :host {
      display: none;
    }

    @media (width <= 820px) {
      :host {
        display: block;
      }
    }

    .bottom-nav {
      position: fixed;
      right: 0;
      bottom: 0;
      left: 0;
      z-index: 35;
      display: flex;
      align-items: stretch;
      justify-content: space-around;
      height: 60px;
      padding-bottom: env(safe-area-inset-bottom, 0);
      background: var(--bg-surface);
      border-top: var(--border-width) solid var(--border-subtle);
      box-shadow: 0 -4px 18px rgb(0 0 0 / 20%);
    }

    .item {
      display: flex;
      flex: 1;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 3px;
      min-width: 0;
      color: var(--text-muted);
      font-size: var(--fs-micro);
      font-weight: 600;
      text-decoration: none;
    }

    .item span {
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .item:hover,
    .item[aria-current='page'] {
      color: var(--accent-primary);
    }

    .item .tpi-icon {
      width: 20px;
      height: 20px;
    }
  `,
})
export class BottomNavComponent {
  readonly items = input.required<readonly NavItem[]>();
}
