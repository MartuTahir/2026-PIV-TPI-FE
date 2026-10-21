import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { TPipe } from '../../i18n';
import { scopeOrganizationPath } from '../../organization/organization-route.util';
import {
  injectCurrentUrl,
  isNavItemActive,
  NavItem,
  RoleNavigation,
} from '../navigation/navigation';

/**
 * Full-height icon rail of the shell (desktop): brand, the role's main destinations and,
 * at the bottom, the rest of its sections. Rail items use the UI kit's `tpi-rail-item`.
 * TODO(ui-kit#36): replace with `GenericSidebar` once the kit ships it.
 */
@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [NgTemplateOutlet, RouterLink, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav class="sidebar" [attr.aria-label]="'navbar.mainNav' | t">
      <a
        class="brand"
        [routerLink]="scopePath(homePath())"
        [attr.aria-label]="brandName() || ('navbar.home' | t)"
        [attr.title]="brandName() || null"
      >
        @if (brandLogoUrl(); as logoUrl) {
          <img class="brand-logo" [src]="logoUrl" alt="" />
        }
        <span>{{ brandName() || 'TUP' }}</span>
      </a>

      <ul class="group" role="list">
        @for (item of navigation().primary; track item.path) {
          <li>
            <ng-container
              [ngTemplateOutlet]="railItem"
              [ngTemplateOutletContext]="{ $implicit: item }"
            />
          </li>
        }
      </ul>

      @if (navigation().secondary.length) {
        <ul class="group secondary" role="list" [attr.aria-label]="'navbar.secondaryNav' | t">
          @for (item of navigation().secondary; track item.path) {
            <li>
              <ng-container
                [ngTemplateOutlet]="railItem"
                [ngTemplateOutletContext]="{ $implicit: item }"
              />
            </li>
          }
        </ul>
      }
    </nav>

    <ng-template #railItem let-item>
      <a
        class="tpi-rail-item"
        [routerLink]="scopePath(item.path)"
        [attr.aria-current]="isActive(item) ? 'page' : null"
        [attr.data-tooltip]="item.labelKey | t"
        [attr.aria-label]="item.labelKey | t"
      >
        <svg class="tpi-icon" aria-hidden="true" focusable="false">
          <use [attr.href]="'#nav-' + item.icon" />
        </svg>
      </a>
    </ng-template>
  `,
  styleUrl: './sidebar.component.css',
})
export class SidebarComponent {
  readonly navigation = input.required<RoleNavigation>();
  readonly brandName = input('');
  readonly brandLogoUrl = input<string | null>(null);
  readonly routePrefix = input('');

  private readonly url = injectCurrentUrl();

  protected isActive(item: NavItem): boolean {
    return isNavItemActive(item, this.url());
  }

  /** The brand links to the role's first destination (its home). */
  protected readonly homePath = computed(() => this.navigation().primary[0]?.path ?? '/dashboard');

  protected scopePath(path: string): string {
    return scopeOrganizationPath(this.routePrefix(), path);
  }
}
