import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { GenericButton } from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { ApiError } from '../../../../core/models/problem-details.model';
import { LoginFlowState } from '../../../../core/services/login-flow-state.service';
import { safeReturnUrl } from '../../../../core/utils/safe-return-url';

const REASON_MESSAGES: Record<string, string> = {
  'session-superseded':
    'Iniciaste sesión desde otro dispositivo, así que cerramos esta sesión acá.',
  'session-closed': 'Tu sesión ya no existe. Iniciá sesión de nuevo.',
  'not-authenticated': 'Necesitás iniciar sesión para continuar.',
  'password-changed': 'Tu contraseña se actualizó. Iniciá sesión con la nueva.',
  onboarded: 'Completaste el onboarding. Iniciá sesión de nuevo para continuar.',
};

/** Password step of the login and two-factor authentication flow. */
@Component({
  selector: 'app-login-page',
  standalone: true,
  imports: [GenericButton, ReactiveFormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './login-page.component.html',
  styles: `
    .auth-page {
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 2rem 1rem;
      background: var(--tpi-bg, #fafafa);
    }
    .auth-card {
      width: min(100%, 28rem);
      padding: 2rem;
      border: 1px solid var(--tpi-border, #ddd);
      border-radius: 1rem;
      background: var(--tpi-surface, #fff);
      box-shadow: 0 1rem 2.5rem rgb(0 0 0 / 10%);
    }
    .auth-header {
      margin-bottom: 1.5rem;
      text-align: center;
    }
    .auth-header p,
    .auth-footer {
      color: var(--tpi-text-secondary, #666);
    }
    .auth-form,
    .field {
      display: grid;
      gap: 0.5rem;
    }
    .auth-form {
      gap: 1rem;
    }
    label {
      font-weight: 600;
    }
    input {
      width: 100%;
      padding: 0.75rem;
      border-radius: 0.5rem;
    }
    input:focus-visible {
      outline: 2px solid var(--tpi-primary, #0056b3);
      outline-offset: 2px;
    }
    .field-error,
    .alert--danger {
      color: var(--tpi-danger, #b42318);
    }
    .field-error {
      font-size: 0.875rem;
    }
    .alert {
      padding: 0.75rem 1rem;
      border-radius: 0.5rem;
      background: color-mix(in srgb, currentColor 10%, transparent);
    }
    .alert--warning {
      color: var(--tpi-warning, #8a4b08);
    }
    .actions-link {
      justify-self: end;
      font-size: 0.875rem;
    }
    generic-button {
      width: 100%;
    }
    .auth-footer {
      margin-top: 1.5rem;
      text-align: center;
      font-size: 0.875rem;
    }
  `,
})
export class LoginPageComponent {
  private readonly formBuilder = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly loginFlowState = inject(LoginFlowState);
  private readonly router = inject(Router);

  protected readonly form = this.formBuilder.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  protected readonly loading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly retryAfter = signal<number | null>(null);
  protected readonly banner = computed(() => {
    const reason = new URLSearchParams(window.location.search).get('reason');
    return reason ? (REASON_MESSAGES[reason] ?? null) : null;
  });

  submit(): void {
    if (this.form.invalid || this.loading()) {
      this.form.markAllAsTouched();
      return;
    }

    this.errorMessage.set(null);
    this.retryAfter.set(null);
    this.loading.set(true);
    const { email, password } = this.form.getRawValue();

    this.authService.login({ email, password }).subscribe({
      next: challenge => {
        this.loading.set(false);
        this.loginFlowState.set({
          challengeId: challenge.challengeId,
          email,
          returnUrl: safeReturnUrl(new URLSearchParams(window.location.search).get('returnUrl')),
        });
        void this.router.navigateByUrl('/verificar-codigo');
      },
      error: (error: unknown) => {
        this.loading.set(false);
        if (error instanceof ApiError) {
          if (error.slug === 'invalid-credentials') {
            this.errorMessage.set('Email o contraseña incorrectos.');
          } else if (error.slug === 'too-many-attempts') {
            this.retryAfter.set(error.problem.retryAfterSeconds ?? 60);
            this.errorMessage.set('Demasiados intentos. Probá de nuevo en un rato.');
          } else if (error.slug === 'validation') {
            this.errorMessage.set('Revisá el email y la contraseña ingresados.');
          } else {
            this.errorMessage.set(error.problem.detail);
          }
        } else {
          this.errorMessage.set('No pudimos conectar con el servidor. Probá de nuevo.');
        }
      },
    });
  }
}
