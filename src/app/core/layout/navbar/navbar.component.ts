import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { TpiButtonComponent } from '@2026-p4-fe/ui/button';
import { AuthService } from '../../auth/auth.service';

/**
 * A single navigation entry rendered in the navbar.
 */
interface NavLink {
  readonly label: string;
  readonly path: string;
}

/**
 * Main application navbar. Renders one link per feature so students can
 * navigate the whole app right after scaffolding it, and a logout action
 * wired to the shared `AuthService`.
 */
@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, TpiButtonComponent],
  template: `
    <nav class="navbar">
      <a class="navbar-brand" routerLink="/dashboard">TPI 2026</a>

      <ul class="navbar-links">
        @for (link of links; track link.path) {
          <li>
            <a [routerLink]="link.path" routerLinkActive="active" class="navbar-link">
              {{ link.label }}
            </a>
          </li>
        }
      </ul>

      <div class="navbar-actions">
        @if (currentUser(); as user) {
          <span class="navbar-user">{{ user.firstName }} {{ user.lastName }}</span>
        }
        <tpi-button label="Logout" variant="ghost" (clicked)="onLogout()" />
      </div>
    </nav>
  `,
  styles: [
    `
      .navbar {
        display: flex;
        align-items: center;
        gap: var(--tpi-space-6, 1.5rem);
        padding: var(--tpi-space-3, 0.75rem) var(--tpi-space-6, 1.5rem);
        background-color: var(--tpi-bg, #fff);
        border-bottom: 1px solid var(--tpi-border, #e5e7eb);
        box-shadow: var(--tpi-shadow-sm, none);
      }

      .navbar-brand {
        font-weight: var(--tpi-font-weight-bold, 700);
        font-size: var(--tpi-font-size-lg, 1.125rem);
        color: var(--tpi-primary, #1565c0);
        text-decoration: none;
        white-space: nowrap;
      }

      .navbar-links {
        display: flex;
        flex: 1;
        flex-wrap: wrap;
        gap: var(--tpi-space-2, 0.5rem);
        list-style: none;
        overflow-x: auto;
      }

      .navbar-link {
        display: inline-block;
        padding: var(--tpi-space-2, 0.5rem) var(--tpi-space-3, 0.75rem);
        border-radius: var(--tpi-radius-md, 0.375rem);
        color: var(--tpi-text-secondary, #4b5563);
        text-decoration: none;
        font-size: var(--tpi-font-size-sm, 0.875rem);
        white-space: nowrap;
      }

      .navbar-link:hover {
        background-color: var(--tpi-surface, #f3f4f6);
      }

      .navbar-link.active {
        background-color: var(--tpi-primary, #1565c0);
        color: #fff;
      }

      .navbar-actions {
        display: flex;
        align-items: center;
        gap: var(--tpi-space-3, 0.75rem);
        white-space: nowrap;
      }

      .navbar-user {
        color: var(--tpi-text, #1f2937);
        font-size: var(--tpi-font-size-sm, 0.875rem);
        font-weight: var(--tpi-font-weight-medium, 500);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NavbarComponent {
  private readonly authService = inject(AuthService);

  /** Current authenticated user, used to render a friendly greeting. */
  readonly currentUser = this.authService.currentUser;

  /** One link per feature. Add new entries here as features are built. */
  readonly links: readonly NavLink[] = [
    { label: 'Dashboard', path: '/dashboard' },
    { label: 'Courses', path: '/courses' },
    { label: 'Challenges', path: '/challenges' },
    { label: 'AI Tutor', path: '/ai-tutor' },
    { label: 'Bank', path: '/bank' },
    { label: 'Marketplace', path: '/marketplace' },
    { label: 'Roadmap', path: '/roadmap' },
    { label: 'Ranking', path: '/ranking' },
    { label: 'Chat', path: '/chat' },
    { label: 'Notifications', path: '/notifications' },
    { label: 'Surveys', path: '/surveys' },
    { label: 'Admin', path: '/admin' },
    { label: 'Profile', path: '/profile' },
  ];

  /** Logs the current user out via the shared AuthService. */
  onLogout(): void {
    this.authService.logout();
  }
}
