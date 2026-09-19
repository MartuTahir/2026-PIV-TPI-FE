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
        border: 1px solid #ddd;
        border-radius: 8px;
      }
      .form-group {
        margin-bottom: 1rem;
        display: flex;
        flex-direction: column;
      }
      input {
        padding: 0.5rem;
        margin-top: 0.25rem;
      }
      button {
        padding: 0.5rem 1rem;
        background: #0056b3;
        color: white;
        border: none;
        border-radius: 4px;
        cursor: pointer;
      }
      button:disabled {
        background: #ccc;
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
