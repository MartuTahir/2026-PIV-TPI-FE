import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

/**
 * Avatar selection page in the onboarding flow.
 */
@Component({
  selector: 'app-avatar-selection-page',
  standalone: true,
  template: `
    <div class="onboarding-step">
      <h2>Select Your Avatar</h2>
      <p>Choose an avatar for your profile.</p>

      <div class="avatar-grid">
        @for (avatar of avatars; track avatar) {
          <button
            class="avatar-btn"
            [class.selected]="selectedAvatar() === avatar"
            (click)="selectAvatar(avatar)"
          >
            {{ avatar }}
          </button>
        }
      </div>

      <div class="actions">
        <button class="primary-btn" (click)="continue()" [disabled]="!selectedAvatar()">
          Continue
        </button>
      </div>
    </div>
  `,
  styles: [
    `
      .onboarding-step {
        max-width: 500px;
        margin: 3rem auto;
        padding: 2rem;
        background: white;
        border-radius: 8px;
        box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
      }
      .avatar-grid {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 1rem;
        margin: 2rem 0;
      }
      .avatar-btn {
        font-size: 2rem;
        background: #f0f0f0;
        border: 2px solid transparent;
        border-radius: 50%;
        padding: 1rem;
        cursor: pointer;
        transition: all 0.2s;
      }
      .avatar-btn:hover {
        background: #e0e0e0;
      }
      .avatar-btn.selected {
        border-color: #0056b3;
        background: #e6f0ff;
      }
      .actions {
        display: flex;
        justify-content: flex-end;
      }
      .primary-btn {
        padding: 0.75rem 1.5rem;
        background: #0056b3;
        color: white;
        border: none;
        border-radius: 4px;
        cursor: pointer;
      }
      .primary-btn:disabled {
        background: #ccc;
        cursor: not-allowed;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AvatarSelectionPageComponent {
  private readonly router = inject(Router);

  readonly avatars = ['🦊', '🦉', '🦁', '🐸', '🐱', '🐼', '🐯', '🐰'];
  readonly selectedAvatar = signal<string | null>(null);

  selectAvatar(avatar: string): void {
    this.selectedAvatar.set(avatar);
  }

  continue(): void {
    void this.router.navigate(['/onboarding/tour']);
  }
}
