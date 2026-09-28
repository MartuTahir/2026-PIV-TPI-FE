import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericInput,
  GenericProgress,
  GenericSpinner,
  GenericText,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { ApiError } from '../../../../core/models/problem-details.model';

function passwordsMatch(group: {
  value: { newPassword: string; confirmPassword: string };
}): ValidationErrors | null {
  return group.value.newPassword === group.value.confirmPassword ? null : { mismatch: true };
}

function scorePassword(password: string): number {
  if (!password) return 0;

  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;
  return Math.min(score, 5);
}

const PASSWORD_STRENGTH_LABELS = ['Muy débil', 'Débil', 'Regular', 'Buena', 'Fuerte', 'Excelente'];

@Component({
  selector: 'app-reset-password-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericInput,
    GenericProgress,
    GenericSpinner,
    GenericText,
    GenericTitle,
  ],
  templateUrl: './reset-password-page.component.html',
  styles: `
    :host {
      display: block;
    }

    .auth-page {
      width: min(100% - 2rem, 30rem);
      margin: 3rem auto;
    }

    .auth-header,
    .form-stack,
    .success-content,
    .password-field {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .auth-header {
      margin-bottom: 1.5rem;
      text-align: center;
    }

    .password-field {
      gap: 0.5rem;
    }

    .actions {
      display: flex;
      justify-content: center;
      margin-top: 0.5rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResetPasswordPageComponent {
  private readonly formBuilder = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly token = this.route.snapshot.queryParamMap.get('token') ?? '';
  protected readonly newPassword = signal('');
  protected readonly passwordScore = computed(() => scorePassword(this.newPassword()));
  protected readonly passwordStrengthLabel = computed(
    () => PASSWORD_STRENGTH_LABELS[this.passwordScore()],
  );

  protected readonly form = this.formBuilder.nonNullable.group(
    {
      // Mirrors PasswordPolicy.MIN_CHARACTERS in users-service; keep both in sync.
      newPassword: [
        '',
        [
          Validators.required,
          Validators.minLength(12),
          Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/),
        ],
      ],
      confirmPassword: ['', Validators.required],
    },
    { validators: passwordsMatch },
  );

  protected readonly loading = signal(false);
  protected readonly success = signal(false);
  protected readonly errorMessage = signal<string | null>(
    this.token ? null : 'El enlace no tiene un token válido.',
  );

  protected updateNewPassword(value: string): void {
    this.newPassword.set(value);
    this.form.controls.newPassword.setValue(value);
  }

  protected submit(): void {
    if (!this.token || this.form.invalid || this.loading()) {
      this.form.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.errorMessage.set(null);
    this.authService
      .confirmPasswordReset({
        token: this.token,
        newPassword: this.form.controls.newPassword.value,
      })
      .subscribe({
        next: () => {
          this.loading.set(false);
          this.success.set(true);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          if (error instanceof ApiError && error.slug === 'invalid-code') {
            this.errorMessage.set(
              'El enlace es inválido, ya fue usado, o venció (dura 15 minutos).',
            );
          } else if (error instanceof ApiError && error.slug === 'validation') {
            this.errorMessage.set('La contraseña no cumple la política requerida.');
          } else {
            this.errorMessage.set('No pudimos restablecer la contraseña. Probá de nuevo.');
          }
        },
      });
  }

  protected goLogin(): void {
    void this.router.navigateByUrl('/login');
  }
}
