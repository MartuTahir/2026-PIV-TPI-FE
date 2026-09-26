import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Router } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericInput,
  GenericProgress,
  GenericSpinner,
  GenericSubtitle,
  GenericText,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { ApiError } from '../../../../core/models/problem-details.model';
import { TokenStoreService } from '../../../../core/services/token-store.service';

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
  selector: 'app-change-password-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericInput,
    GenericProgress,
    GenericSpinner,
    GenericSubtitle,
    GenericText,
    GenericTitle,
  ],
  templateUrl: './change-password-page.component.html',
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
export class ChangePasswordPageComponent {
  private readonly formBuilder = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly tokenStore = inject(TokenStoreService);
  private readonly router = inject(Router);

  protected readonly forced = computed(() => this.tokenStore.mustChangePassword());
  protected readonly newPassword = signal('');
  protected readonly passwordScore = computed(() => scorePassword(this.newPassword()));
  protected readonly passwordStrengthLabel = computed(
    () => PASSWORD_STRENGTH_LABELS[this.passwordScore()],
  );

  protected readonly form = this.formBuilder.nonNullable.group(
    {
      currentPassword: ['', Validators.required],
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
  protected readonly errorMessage = signal<string | null>(null);

  protected updateNewPassword(value: string): void {
    this.newPassword.set(value);
    this.form.controls.newPassword.setValue(value);
  }

  protected submit(): void {
    if (this.form.invalid || this.loading()) {
      this.form.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.errorMessage.set(null);
    const { currentPassword, newPassword } = this.form.getRawValue();

    this.authService.changePassword({ currentPassword, newPassword }).subscribe({
      next: () => {
        this.loading.set(false);
        this.authService.clearLocalSession();
        void this.router.navigate(['/login'], { queryParams: { reason: 'password-changed' } });
      },
      error: (error: unknown) => {
        this.loading.set(false);
        if (error instanceof ApiError) {
          if (error.slug === 'invalid-credentials') {
            this.errorMessage.set('La contraseña actual es incorrecta.');
          } else if (error.slug === 'validation') {
            this.errorMessage.set('La nueva contraseña no cumple la política requerida.');
          } else {
            this.errorMessage.set(error.problem.detail);
          }
        } else {
          this.errorMessage.set('No pudimos cambiar la contraseña. Probá de nuevo.');
        }
      },
    });
  }
}
