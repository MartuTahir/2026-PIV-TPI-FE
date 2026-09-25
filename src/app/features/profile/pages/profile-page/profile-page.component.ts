import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { JsonPipe } from '@angular/common';
import { Router } from '@angular/router';

import { GenericButton } from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';

/**
 * User profile view and edit page.
 */
@Component({
  selector: 'app-profile-page',
  standalone: true,
  imports: [JsonPipe, GenericButton],
  template: `
    <div class="profile-layout">
      <header class="profile-header">
        <h2>My Profile</h2>
        <generic-button variant="magenta" size="sm" (click)="logout()">Logout</generic-button>
      </header>

      <div class="profile-content">
        @if (user(); as currentUser) {
          <div class="user-card">
            <div class="user-avatar">
              {{ currentUser.firstName[0] }}{{ currentUser.lastName[0] }}
            </div>
            <div class="user-info">
              <h3>{{ currentUser.firstName }} {{ currentUser.lastName }}</h3>
              <p>Email: {{ currentUser.email }}</p>
              <p>Role: {{ currentUser.role }}</p>
            </div>
          </div>

          <div class="debug-data">
            <h4>Raw Session Data</h4>
            <pre>{{ currentUser | json }}</pre>
          </div>
        } @else {
          <p>No user data available.</p>
        }
      </div>
    </div>
  `,
  styles: [
    `
      .profile-layout {
        max-width: 800px;
        margin: 0 auto;
        padding: 2rem;
        color: var(--tpi-text, inherit);
      }
      .profile-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        border-bottom: 1px solid var(--tpi-border, #ddd);
        padding-bottom: 1rem;
        margin-bottom: 2rem;
      }
      .profile-header h2 {
        color: var(--tpi-text, inherit);
      }
      .user-card {
        display: flex;
        align-items: center;
        gap: 2rem;
        background: var(--tpi-surface, #fff);
        color: var(--tpi-text, #16130f);
        border: 1px solid var(--tpi-border, #ddd);
        padding: 2rem;
        border-radius: 8px;
        box-shadow: 0 2px 4px rgba(0, 0, 0, 0.15);
      }
      .user-avatar {
        width: 80px;
        height: 80px;
        background: var(--tpi-primary, #0c2e32);
        color: #ffffff;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 2rem;
        font-weight: bold;
        flex-shrink: 0;
      }
      .user-info h3 {
        color: var(--tpi-text, inherit);
        margin-bottom: 0.5rem;
      }
      .user-info p {
        color: var(--tpi-text-secondary, #666);
        margin: 0.25rem 0;
      }
      .debug-data {
        margin-top: 2rem;
        background: var(--tpi-surface, #f8f9fa);
        color: var(--tpi-text, inherit);
        border: 1px solid var(--tpi-border, #ddd);
        padding: 1rem;
        border-radius: 4px;
        overflow-x: auto;
      }
      .debug-data h4 {
        color: var(--tpi-text, inherit);
        margin-bottom: 0.5rem;
      }
      .debug-data pre {
        color: var(--tpi-text-secondary, inherit);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfilePageComponent {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  /** Signal holding the current user data */
  readonly user = this.authService.currentUser;

  /**
   * Triggers the logout process.
   */
  logout(): void {
    this.authService.logout().subscribe({
      next: () => void this.router.navigateByUrl('/login'),
      error: () => void this.router.navigateByUrl('/login'),
    });
  }
}
