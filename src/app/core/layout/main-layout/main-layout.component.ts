import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';

import { filter, skip } from 'rxjs';

import { AuthService } from '../../auth/auth.service';
import { TermsNoticeBannerComponent } from '../../../features/auth/ui/terms-notice-banner/terms-notice-banner.component';
import { TPipe } from '../../i18n';
import { PermissionsService } from '../../services/permissions.service';
import { TokenStoreService } from '../../services/token-store.service';
import { BottomNavComponent } from '../bottom-nav/bottom-nav.component';
import { NavIconSpriteComponent } from '../nav-icon-sprite/nav-icon-sprite.component';
import { backofficeNavigation, NAVIGATION_BY_ROLE, primaryRole } from '../navigation/navigation';
import { SidebarComponent } from '../sidebar/sidebar.component';
import { TopbarComponent, TopbarUser } from '../topbar/topbar.component';

/**
 * Shell for every authenticated route, as in the redesign mock: full-height icon rail
 * on the left, top bar with notifications and the account menu, and the active feature
 * underneath. On small screens the rail becomes a bottom tab bar.
 */
@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [
    RouterOutlet,
    TPipe,
    NavIconSpriteComponent,
    SidebarComponent,
    TopbarComponent,
    BottomNavComponent,
    TermsNoticeBannerComponent,
  ],
  template: `
    <a class="skip-link" href="#main" (click)="skipToMain($event)">
      {{ 'navbar.skipToContent' | t }}
    </a>
    <app-nav-icon-sprite />

    <div class="shell">
      <app-sidebar [navigation]="navigation()" />
      <div class="shell-col">
        <app-topbar
          [user]="user()"
          [homePath]="navigation().primary[0]?.path ?? '/dashboard'"
          (signOut)="signOut()"
          (photoExpired)="refreshAvatar()"
        />
        <app-terms-notice-banner />
        <main id="main" class="content" tabindex="-1" #main>
          <router-outlet />
        </main>
      </div>
    </div>

    <app-bottom-nav [items]="navigation().primary" [secondary]="navigation().secondary" />
  `,
  styles: [
    `
      :host {
        display: block;
        min-height: 100vh;
        background-color: var(--bg-app);
      }

      .shell {
        display: flex;
        width: 100%;
        min-height: 100vh;
      }

      .shell-col {
        display: flex;
        flex: 1;
        flex-direction: column;
        min-width: 0;
      }

      .content {
        flex: 1;
        width: 100%;
        min-width: 0;
        max-width: 1600px;
        margin: 0 auto;
        padding: 22px 32px 32px;
      }

      .content:focus {
        outline: none;
      }

      .skip-link {
        position: absolute;
        top: 8px;
        left: 8px;
        z-index: 100;
        padding: 8px 14px;
        border-radius: var(--radius-control);
        background: var(--accent-primary-fill);
        color: var(--on-accent-primary);
        font-weight: 700;
        text-decoration: none;
        transform: translateY(-200%);
      }

      .skip-link:focus-visible {
        transform: none;
      }

      @media (width <= 820px) {
        .shell {
          display: block;
        }

        .content {
          padding: 18px 16px 84px;
        }
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MainLayoutComponent {
  private readonly authService = inject(AuthService);
  private readonly tokenStore = inject(TokenStoreService);
  private readonly permissions = inject(PermissionsService);
  private readonly router = inject(Router);
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');

  /** The Backoffice roles get the groups they may open; the others, their fixed navigation. */
  protected readonly navigation = computed(() => {
    const role = primaryRole(this.tokenStore.roles());
    return role === 'ADMIN' || role === 'GESTOR'
      ? backofficeNavigation(capability => this.permissions.can(capability))
      : NAVIGATION_BY_ROLE[role];
  });

  protected readonly user = computed<TopbarUser | null>(() => {
    const current = this.authService.currentUser();
    if (!current) return null;
    return {
      firstName: current.firstName,
      lastName: current.lastName,
      legajo: current.legajo ?? null,
      avatarUrl: current.avatarUrl ?? null,
      role: primaryRole(this.tokenStore.roles()),
    };
  });

  constructor() {
    // After each in-app navigation, start keyboard and screen reader users at the new content.
    this.router.events
      .pipe(
        filter(event => event instanceof NavigationEnd),
        skip(1),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.main().nativeElement.focus({ preventScroll: true }));
  }

  /** Moves focus to the page content so the next Tab starts there, not in the rail. */
  protected skipToMain(event: Event): void {
    event.preventDefault();
    this.main().nativeElement.focus();
  }

  protected refreshAvatar(): void {
    this.authService.refreshAvatarUrl();
  }

  protected signOut(): void {
    this.authService.logout().subscribe({
      next: () => void this.router.navigateByUrl('/login'),
      error: () => void this.router.navigateByUrl('/login'),
    });
  }
}
