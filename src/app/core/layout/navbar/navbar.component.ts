import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { GenericButton, GenericNavbar, GenericNavItem } from '@2026-p4-fe/ui';
import { AuthService } from '../../auth/auth.service';

/**
 * Main application navbar. Integrates the arcade neon `GenericNavbar` from `@2026-p4-fe/ui`,
 * rendering feature navigation items with arcade icons, a reactive active route indicator,
 * theme toggle, responsive mobile panel, and logout wired to `AuthService`.
 */
@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [GenericNavbar, GenericButton],
  template: `
    <generic-navbar
      brandLabel="TPI 2026"
      [items]="items"
      [activeId]="activeId()"
      (itemClick)="onItemClick($event)"
    >
      <div account class="navbar-account">
        @if (currentUser(); as user) {
          <span class="user-greeting">{{ user.firstName }} {{ user.lastName }}</span>
        }
        <generic-button variant="ghost" size="sm" (click)="onLogout()">Logout</generic-button>
      </div>
    </generic-navbar>
  `,
  styles: [
    `
      :host {
        display: block;
        width: 100%;
        max-width: 100vw;
        overflow-x: clip;
      }

      .navbar-account {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        flex-shrink: 0;
      }

      .user-greeting {
        font-size: 0.875rem;
        font-weight: 500;
        color: var(--tpi-text, currentColor);
        white-space: nowrap;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NavbarComponent {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  /** Current authenticated user, used to render a friendly greeting. */
  readonly currentUser = this.authService.currentUser;

  /** Active route id tracked for highlighting in the navbar. */
  readonly activeId = signal<string>(this.router.url);

  /** One link per feature with neon arcade icons matching the design system. */
  readonly items: GenericNavItem[] = [
    { id: '/dashboard', label: 'Dashboard', icon: 'star' },
    { id: '/courses', label: 'Courses', icon: 'scroll' },
    { id: '/challenges', label: 'Challenges', icon: 'fire' },
    { id: '/ai-tutor', label: 'AI Tutor', icon: 'quiz' },
    { id: '/bank', label: 'Bank', icon: 'coin' },
    { id: '/marketplace', label: 'Marketplace', icon: 'chest' },
    { id: '/roadmap', label: 'Roadmap', icon: 'scroll' },
    { id: '/ranking', label: 'Ranking', icon: 'trophy' },
    { id: '/chat', label: 'Chat', icon: 'chat' },
    { id: '/notifications', label: 'Notifications', icon: 'bell' },
    { id: '/surveys', label: 'Surveys', icon: 'quiz' },
    { id: '/admin', label: 'Admin', icon: 'lock' },
    { id: '/profile', label: 'Profile', icon: 'user' },
  ];

  constructor() {
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(event => {
        this.activeId.set(event.urlAfterRedirects || event.url);
      });
  }

  /** Navigates to the selected feature route. */
  onItemClick(item: GenericNavItem): void {
    void this.router.navigateByUrl(item.id);
  }

  /** Logs the current user out via the shared AuthService. */
  onLogout(): void {
    this.authService.logout();
  }
}
