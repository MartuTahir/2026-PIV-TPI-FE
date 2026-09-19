import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { GenericButton } from '@2026-p4-fe/ui';

/**
 * Page component to link the user's GitHub account during onboarding.
 */
@Component({
  selector: 'app-github-link-page',
  standalone: true,
  imports: [FormsModule, GenericButton],
  template: `
    <div class="onboarding-step">
      <h2>Link your GitHub Account</h2>
      <p>We need your GitHub username to track your assignments.</p>

      <div class="input-group">
        <label for="githubUsername">GitHub Username</label>
        <input
          id="githubUsername"
          [(ngModel)]="username"
          placeholder="e.g. octocat"
          (input)="validateUsername()"
        />
      </div>

      @if (errorMsg()) {
        <div class="error">{{ errorMsg() }}</div>
      }

      <div class="actions">
        <generic-button
          variant="cyan"
          size="md"
          [disabled]="!isValid() || isLoading()"
          (click)="submit()"
        >
          Continue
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
      .input-group {
        margin: 1.5rem 0;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
      }
      label {
        color: var(--tpi-text, inherit);
        font-weight: 500;
      }
      input {
        padding: 0.75rem;
        background: var(--tpi-bg, #fff);
        color: var(--tpi-text, inherit);
        border: 1px solid var(--tpi-border, #ccc);
        border-radius: 4px;
        font-size: 1rem;
      }
      input:focus {
        outline: 2px solid var(--tpi-primary, #00fff7);
        border-color: transparent;
      }
      .error {
        color: var(--tpi-danger, #ff4d4f);
        font-size: 0.875rem;
      }
      .actions {
        display: flex;
        justify-content: flex-end;
        margin-top: 2rem;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GithubLinkPageComponent {
  private readonly router = inject(Router);

  /** Optional pre-filled username input */
  readonly prefilledUsername = input<string>('');

  /** Output event when github is linked */
  readonly linked = output<string>();

  /** Current inputted username */
  readonly username = signal<string>('');

  /** Validation error message */
  readonly errorMsg = signal<string | null>(null);

  /** Validation valid state */
  readonly isValid = signal(false);

  /** Loading state */
  readonly isLoading = signal(false);

  /** Validates the current username */
  validateUsername(): void {
    const value = this.username();
    if (value.length < 3) {
      this.errorMsg.set('Username is too short');
      this.isValid.set(false);
    } else {
      this.errorMsg.set(null);
      this.isValid.set(true);
    }
  }

  /** Submit the GitHub link step */
  submit(): void {
    this.isLoading.set(true);
    setTimeout(() => {
      this.linked.emit(this.username());
      this.isLoading.set(false);
      void this.router.navigate(['/onboarding/avatar']);
    }, 500);
  }
}
