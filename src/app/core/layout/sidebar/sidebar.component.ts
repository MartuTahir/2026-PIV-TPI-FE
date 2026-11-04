import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericIcon } from '@2026-p4-fe/ui';

import { environment } from '../../../../environments/environment';
import { TPipe } from '../../i18n';
import { isPlatformRoute, scopeOrganizationPath } from '../../organization/organization-route.util';
import {
  injectCurrentUrl,
  isNavItemActive,
  NavItem,
  RoleNavigation,
} from '../navigation/navigation';
import { OrganizationBrandComponent } from '../organization-brand/organization-brand.component';

/**
 * Full-height icon rail of the shell (desktop): brand, the role's main destinations and,
 * at the bottom, the rest of its sections. Rail items use the UI kit's `tpi-rail-item`.
 * TODO(ui-kit#36): replace with `GenericSidebar` once the kit ships it.
 */
@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [NgTemplateOutlet, OrganizationBrandComponent, RouterLink, TPipe, GenericIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav class="sidebar" [attr.aria-label]="'navbar.mainNav' | t">
      @if (routePrefix()) {
        <app-organization-brand
          class="brand"
          [homePath]="scopePath(homePath())"
          [customBrand]="true"
          [organizationName]="brandName()"
          [organizationLogoUrl]="brandLogoUrl()"
        />
      } @else if (isPlatform()) {
        <a
          class="brand"
          [routerLink]="homePath()"
          [attr.aria-label]="'organization.platform.navigation.brand' | t"
        >
          <img class="brand-logo" src="assets/favicon.svg" width="24" height="24" alt="" />
        </a>
      } @else if (logoEnabled) {
        <app-organization-brand class="brand" [homePath]="homePath()" />
      } @else {
        <a class="brand" [routerLink]="homePath()" [attr.aria-label]="'navbar.home' | t">
          {{ brandName() || ('organization.platform.navigation.brand' | t) }}
        </a>
      }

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

      @if (navigation().secondary.length || !isPlatform()) {
        <ul class="group secondary" role="list" [attr.aria-label]="'navbar.secondaryNav' | t">
          @for (item of navigation().secondary; track item.path) {
            <li>
              <ng-container
                [ngTemplateOutlet]="railItem"
                [ngTemplateOutletContext]="{ $implicit: item }"
              />
            </li>
          }
          @if (!isPlatform()) {
            <li>
              <a
                class="tpi-rail-item"
                [routerLink]="scopePath('/help')"
                [attr.aria-current]="isActive(helpItem) ? 'page' : null"
                [attr.data-tooltip]="'helpCenter.title' | t"
                [attr.aria-label]="'helpCenter.title' | t"
              >
                <generic-icon name="quiz" [size]="24" />
              </a>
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
  protected readonly helpItem: NavItem = {
    path: '/help',
    labelKey: 'helpCenter.title',
    icon: 'book',
  };
  protected readonly isPlatform = computed(() => isPlatformRoute(this.url()));

  protected isActive(item: NavItem): boolean {
    return isNavItemActive(item, this.url());
  }

  /** The brand links to the role's first destination (its home). */
  protected readonly homePath = computed(() => this.navigation().primary[0]?.path ?? '/dashboard');

  protected scopePath(path: string): string {
    return scopeOrganizationPath(this.routePrefix(), path);
  }

  /** The organization logo replaces the text brand only when its flag is on (SYS-07). */
  protected readonly logoEnabled = environment.organizationLogoEnabled;
}
