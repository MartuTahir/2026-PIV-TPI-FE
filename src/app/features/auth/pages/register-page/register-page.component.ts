import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

/**
 * Smart component for user registration.
 */
@Component({
  selector: 'app-register-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="register-container">
      <h2>Register Account</h2>
      <form [formGroup]="registerForm" (ngSubmit)="onSubmit()">
        <div class="form-group">
          <label for="firstName">First Name</label>
          <input id="firstName" formControlName="firstName" />
        </div>

        <div class="form-group">
          <label for="lastName">Last Name</label>
          <input id="lastName" formControlName="lastName" />
        </div>

        <div class="form-group">
          <label for="studentId">Student ID (Legajo)</label>
          <input id="studentId" formControlName="studentId" />
        </div>

        <div class="form-group">
          <label for="email">Institutional Email</label>
          <input id="email" type="email" formControlName="email" />
        </div>

        <div class="form-group">
          <label for="password">Password</label>
          <input id="password" type="password" formControlName="password" />
        </div>

        <div class="form-group">
          <label for="invitationCode">Invitation Code</label>
          <input id="invitationCode" formControlName="invitationCode" />
        </div>

        <button type="submit" [disabled]="registerForm.invalid || isLoading()">
          @if (isLoading()) {
            Registering...
          } @else {
            Register
          }
        </button>

        <p>
          Already have an account?
          <a routerLink="/login">Log in here</a>
        </p>
      </form>
    </div>
  `,
  styles: [
    `
      .register-container {
        max-width: 400px;
        margin: 2rem auto;
        padding: 2rem;
        background: var(--tpi-surface, #fff);
        color: var(--tpi-text, #16130f);
        border: 1px solid var(--tpi-border, #ddd);
        border-radius: 8px;
        box-shadow: 0 4px 6px rgba(0, 0, 0, 0.15);
      }
      .register-container h2 {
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
export class RegisterPageComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly router = inject(Router);

  /** Loading state signal */
  readonly isLoading = signal(false);

  /** Registration form group */
  readonly registerForm = this.fb.group({
    firstName: ['', [Validators.required]],
    lastName: ['', [Validators.required]],
    studentId: ['', [Validators.required]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    invitationCode: ['', [Validators.required]],
  });

  /**
   * Submit registration payload.
   */
  onSubmit(): void {
    if (this.registerForm.invalid) {
      return;
    }

    this.isLoading.set(true);
    // Simulate HTTP call
    setTimeout(() => {
      this.isLoading.set(false);
      void this.router.navigate(['/verify-email']);
    }, 1000);
  }
}
