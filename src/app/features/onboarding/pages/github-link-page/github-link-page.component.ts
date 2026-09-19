import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

/**
 * Page component to link the user's GitHub account during onboarding.
 */
@Component({
  selector: 'app-github-link-page',
  standalone: true,
  imports: [FormsModule],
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
        <button (click)="submit()" [disabled]="!isValid() || isLoading()">Continue</button>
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
      .input-group {
        margin: 1.5rem 0;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
      }
      input {
        padding: 0.75rem;
        border: 1px solid #ccc;
        border-radius: 4px;
      }
      .error {
        color: red;
        font-size: 0.875rem;
      }
      .actions {
        display: flex;
        justify-content: flex-end;
        margin-top: 2rem;
      }
      button {
        padding: 0.75rem 1.5rem;
        background: #2ea043;
        color: white;
        border: none;
        border-radius: 4px;
        cursor: pointer;
      }
      button:disabled {
        background: #94d3a2;
        cursor: not-allowed;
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
