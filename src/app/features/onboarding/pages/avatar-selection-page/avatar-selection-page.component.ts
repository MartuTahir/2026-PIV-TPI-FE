import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { GenericButton } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

/**
 * Avatar selection page in the onboarding flow.
 */
@Component({
  selector: 'app-avatar-selection-page',
  standalone: true,
  imports: [GenericButton, TPipe],
  template: `
    <div class="onboarding-step">
      <h2>{{ 'onboarding.avatar.title' | t }}</h2>
      <p>{{ 'onboarding.avatar.lead' | t }}</p>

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
        <generic-button
          variant="primary"
          size="md"
          [disabled]="!selectedAvatar()"
          (click)="continue()"
        >
          {{ 'onboarding.continue' | t }}
        </generic-button>
      </div>
    </div>
  `,
  styles: [
    `
      .onboarding-step {
        max-width: 500px;
        margin: 3rem auto;
        padding: 2rem;
        background: var(--tpi-surface, #fff);
        color: var(--tpi-text, #16130f);
        border: 1px solid var(--tpi-border, #ddd);
        border-radius: 8px;
        box-shadow: 0 4px 6px rgba(0, 0, 0, 0.15);
      }
      h2 {
        color: var(--tpi-text, inherit);
        margin-bottom: 0.5rem;
      }
      p {
        color: var(--tpi-text-secondary, #666);
      }
      .avatar-grid {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 1rem;
        margin: 2rem 0;
      }
      .avatar-btn {
        font-size: 2rem;
        background: var(--tpi-surface-alt);
        color: var(--tpi-text, inherit);
        border: 2px solid transparent;
        border-radius: 50%;
        padding: 1rem;
        cursor: pointer;
        transition: all 0.2s;
      }
      .avatar-btn:hover {
        background: var(--tpi-border, #e0e0e0);
      }
      .avatar-btn.selected {
        border-color: var(--tpi-primary, #00fff7);
        background: var(--tpi-surface, #e6f0ff);
        box-shadow: 0 0 8px var(--tpi-primary, #00fff7);
      }
      .actions {
        display: flex;
        justify-content: flex-end;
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
