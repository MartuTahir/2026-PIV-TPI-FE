import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';

/**
 * Smart component for user login.
 */
@Component({
  selector: 'app-login-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="login-container">
      <h2>Sign In</h2>
      <form [formGroup]="loginForm" (ngSubmit)="onSubmit()">
        <div class="form-group">
          <label for="email">Email</label>
          <input id="email" type="email" formControlName="email" placeholder="student@utn.edu.ar" />
        </div>

        <div class="form-group">
          <label for="password">Password</label>
          <input id="password" type="password" formControlName="password" />
        </div>

        @if (errorMsg()) {
          <div class="error-banner">{{ errorMsg() }}</div>
        }

        <button type="submit" [disabled]="loginForm.invalid || isLoading()">
          @if (isLoading()) {
            Logging in...
          } @else {
            Log In
          }
        </button>

        <p>
          Don't have an account?
          <a routerLink="/register">Register here</a>
        </p>
      </form>
    </div>
  `,
  styles: [
    `
      .login-container {
        max-width: 400px;
        margin: 4rem auto;
        padding: 2rem;
        background: var(--tpi-surface, #fff);
        color: var(--tpi-text, #16130f);
        border: 1px solid var(--tpi-border, #ddd);
        border-radius: 8px;
        box-shadow: 0 4px 6px rgba(0, 0, 0, 0.15);
      }
      .login-container h2 {
        color: var(--tpi-text, inherit);
        margin-bottom: 1.5rem;
      }
      .form-group {
        margin-bottom: 1rem;
        display: flex;
        flex-direction: column;
      }
      label {
        color: var(--tpi-text, inherit);
        font-weight: 500;
        font-size: 0.875rem;
      }
      input {
        padding: 0.6rem;
        margin-top: 0.25rem;
        background: var(--tpi-bg, #fff);
        color: var(--tpi-text, inherit);
        border: 1px solid var(--tpi-border, #ccc);
        border-radius: 4px;
      }
      input:focus {
        outline: 2px solid var(--tpi-primary, #00fff7);
        border-color: transparent;
      }
      button {
        width: 100%;
        padding: 0.75rem 1rem;
        background: var(--tpi-primary, #0056b3);
        color: white;
        border: none;
        border-radius: 4px;
        cursor: pointer;
        font-weight: 600;
        margin-top: 1rem;
      }
      button:disabled {
        opacity: 0.6;
        cursor: not-allowed;
      }
      .error-banner {
        color: var(--tpi-danger, #ff4d4f);
        margin-bottom: 1rem;
        font-size: 0.875rem;
      }
      p {
        color: var(--tpi-text-secondary, #666);
        margin-top: 1rem;
      }
      a {
        color: var(--tpi-primary, #0056b3);
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginPageComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  /** Form group for the login inputs */
  readonly loginForm = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  /** Loading state signal */
  readonly isLoading = signal(false);
  /** Error message signal */
  readonly errorMsg = signal<string | null>(null);

  /**
   * Handle the login form submission.
   */
  onSubmit(): void {
    if (this.loginForm.invalid) {
      return;
    }

    this.isLoading.set(true);
    this.errorMsg.set(null);

    const credentials = this.loginForm.getRawValue();

    this.authService.login(credentials).subscribe({
      next: () => {
        this.isLoading.set(false);
        void this.router.navigate(['/onboarding']);
      },
      error: () => {
        this.isLoading.set(false);
        this.errorMsg.set('Invalid email or password.');
      },
    });
  }
}
