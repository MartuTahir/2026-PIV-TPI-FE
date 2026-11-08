import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { GenericConfirmModal, GenericIcon } from '@2026-p4-fe/ui';

import { environment } from '../../../../environments/environment';
import { TPipe } from '../../i18n';
import { isPlatformRoute, scopeOrganizationPath } from '../../organization/organization-route.util';
import {
  injectCurrentUrl,
  isNavItemActive,
  NavItem,
  navItemLink,
  RoleNavigation,
} from '../navigation/navigation';
import { OrganizationBrandComponent } from '../organization-brand/organization-brand.component';
import { SidebarStateService } from './sidebar-state.service';

/**
 * Sidebar of the shell (desktop), after the redesign mock: the brand, the role's destinations as
 * icon and label rows, the rest of its sections after a divider and, at the bottom, the terms and
 * the way out of the session. It collapses to an icon rail whose labels show as tooltips on hover
 * and on focus. Rows use the UI kit's `tpi-rail-item` and `tpi-rail-toggle` classes.
 * TODO(ui-kit#409): replace with `GenericSidebar` once it collapses and takes a footer.
 */
@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    GenericConfirmModal,
    GenericIcon,
    OrganizationBrandComponent,
    RouterLink,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[style.--sidebar-width]': 'state.width()',
  },
  template: `
    <nav
      id="shell-sidebar"
      class="sidebar"
      [class.collapsed]="collapsed()"
      [attr.aria-label]="'navbar.mainNav' | t"
    >
      <div class="head">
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
        <!-- ui-kit#409: GenericSidebar has no collapse toggle yet -->
        <button
          type="button"
          class="tpi-rail-toggle toggle"
          aria-controls="shell-sidebar"
          [attr.aria-expanded]="!collapsed()"
          [attr.aria-label]="toggleLabelKey() | t"
          [attr.data-tooltip]="collapsed() ? (toggleLabelKey() | t) : null"
          (click)="toggle()"
        >
          <svg class="tpi-icon chevron" aria-hidden="true" focusable="false">
            <use href="#nav-chevron" />
          </svg>
        </button>
      </div>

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

      <div class="foot">
        @if (!isPlatform()) {
          <a
            class="tpi-rail-item item help"
            [routerLink]="scopePath('/help')"
            [attr.aria-current]="isActive(helpItem) ? 'page' : null"
            [attr.aria-label]="collapsed() ? ('helpCenter.title' | t) : null"
            [attr.data-tooltip]="collapsed() ? ('helpCenter.title' | t) : null"
          >
            <generic-icon class="tpi-icon" name="quiz" [size]="23" />
            <span class="tpi-rail-label label">{{ 'helpCenter.title' | t }}</span>
          </a>
        }
        <a
          class="tpi-rail-item item terms"
          [routerLink]="termsPath()"
          [attr.aria-label]="collapsed() ? ('navbar.sidebar.terms' | t) : null"
          [attr.data-tooltip]="collapsed() ? ('navbar.sidebar.terms' | t) : null"
        >
          <svg class="tpi-icon" aria-hidden="true" focusable="false">
            <use href="#nav-report" />
          </svg>
          <span class="tpi-rail-label label">{{ 'navbar.sidebar.terms' | t }}</span>
        </a>
        <!-- ui-kit#409: GenericSidebar has no footer slot for the sign-out action -->
        <button
          type="button"
          class="tpi-rail-item item signout"
          [attr.aria-label]="collapsed() ? ('navbar.account.signOut' | t) : null"
          [attr.data-tooltip]="collapsed() ? ('navbar.account.signOut' | t) : null"
          (click)="signOutConfirmOpen.set(true)"
        >
          <svg class="tpi-icon" aria-hidden="true" focusable="false">
            <use href="#nav-logout" />
          </svg>
          <span class="tpi-rail-label label">{{ 'navbar.account.signOut' | t }}</span>
        </button>
      </div>
    </nav>

    <ng-template #railItem let-item>
      <a
        class="tpi-rail-item item"
        [routerLink]="linkTo(item)"
        [attr.aria-current]="isActive(item) ? 'page' : null"
        [attr.aria-label]="collapsed() ? (item.labelKey | t) : null"
        [attr.data-tooltip]="collapsed() ? (item.labelKey | t) : null"
      >
        <svg class="tpi-icon" aria-hidden="true" focusable="false">
          <use [attr.href]="'#nav-' + item.icon" />
        </svg>
        <span class="tpi-rail-label label">{{ item.labelKey | t }}</span>
      </a>
    </ng-template>

    <!-- Same confirmation as the account menu, so an accidental click keeps the session. -->
    <generic-confirm-modal
      [(open)]="signOutConfirmOpen"
      [title]="'navbar.account.signOutConfirmTitle' | t"
      [message]="'navbar.account.signOutConfirmText' | t"
      [confirmLabel]="'navbar.account.signOut' | t"
      [cancelLabel]="'common.actions.cancel' | t"
      destructive
      (confirmed)="signOut.emit()"
    />
  `,
  styleUrl: './sidebar.component.css',
})
export class SidebarComponent {
  readonly navigation = input.required<RoleNavigation>();
  readonly brandName = input('');
  readonly brandLogoUrl = input<string | null>(null);
  readonly routePrefix = input('');
  /** The course on screen, if any: its sections are linked straight, with no redirect in between. */
  readonly courseId = input<string | null>(null);
  /** The person confirmed they want to end the session. */
  readonly signOut = output<void>();

  protected readonly state = inject(SidebarStateService);
  protected readonly collapsed = this.state.collapsed;
  /** Open while the person confirms signing out from the footer. */
  protected readonly signOutConfirmOpen = signal(false);

  private readonly url = injectCurrentUrl();
  protected readonly helpItem: NavItem = {
    path: '/help',
    labelKey: 'helpCenter.title',
    icon: 'book',
  };
  protected readonly isPlatform = computed(() => isPlatformRoute(this.url()));

  protected readonly toggleLabelKey = computed(() =>
    this.collapsed() ? 'navbar.sidebar.expand' : 'navbar.sidebar.collapse',
  );

  protected isActive(item: NavItem): boolean {
    return isNavItemActive(item, this.url());
  }

  protected linkTo(item: NavItem): string {
    return this.scopePath(navItemLink(item, this.courseId()));
  }

  /** The brand links to the role's first destination (its home). */
  protected readonly homePath = computed(() => this.navigation().primary[0]?.path ?? '/dashboard');

  /** Platform accounts have no organization: their pages live beneath `/platform`. */
  protected readonly termsPath = computed(() =>
    this.isPlatform() ? '/platform/terms' : this.scopePath('/terms'),
  );

  protected scopePath(path: string): string {
    return scopeOrganizationPath(this.routePrefix(), path);
  }

  protected toggle(): void {
    this.state.toggle();
  }

  /** The organization logo replaces the text brand only when its flag is on (SYS-07). */
  protected readonly logoEnabled = environment.organizationLogoEnabled;
}
