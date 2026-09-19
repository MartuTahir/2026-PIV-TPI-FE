import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AuthService } from '../../../../core/auth/auth.service';
import { JsonPipe } from '@angular/common';

/**
 * User profile view and edit page.
 */
@Component({
  selector: 'app-profile-page',
  standalone: true,
  imports: [JsonPipe],
  template: `
    <div class="profile-layout">
      <header class="profile-header">
        <h2>My Profile</h2>
        <button class="logout-btn" (click)="logout()">Logout</button>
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
      }
      .profile-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        border-bottom: 1px solid #ddd;
        padding-bottom: 1rem;
        margin-bottom: 2rem;
      }
      .logout-btn {
        background: #dc3545;
        color: white;
        border: none;
        padding: 0.5rem 1rem;
        border-radius: 4px;
        cursor: pointer;
      }
      .user-card {
        display: flex;
        align-items: center;
        gap: 2rem;
        background: white;
        padding: 2rem;
        border-radius: 8px;
        box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
      }
      .user-avatar {
        width: 80px;
        height: 80px;
        background: #0056b3;
        color: white;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 2rem;
        font-weight: bold;
      }
      .debug-data {
        margin-top: 2rem;
        background: #f8f9fa;
        padding: 1rem;
        border-radius: 4px;
        overflow-x: auto;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfilePageComponent {
  private readonly authService = inject(AuthService);

  /** Signal holding the current user data */
  readonly user = this.authService.currentUser;

  /**
   * Triggers the logout process.
   */
  logout(): void {
    this.authService.logout();
  }
}
