import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericInput,
  GenericSpinner,
  GenericSubtitle,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ApiError } from '../../../../core/models/problem-details.model';
import { ToastService } from '../../../../core/services/toast.service';

@Component({
  selector: 'app-forgot-password-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericInput,
    GenericSpinner,
    GenericSubtitle,
    GenericTitle,
    TPipe,
  ],
  templateUrl: './forgot-password-page.component.html',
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
    .success-content {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .auth-header {
      margin-bottom: 1.5rem;
      text-align: center;
    }

    .actions {
      display: flex;
      justify-content: center;
      margin-top: 0.5rem;
    }

    .alt-links {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.85rem;
    }

    .link {
      padding: 0;
      border: 0;
      background: none;
      font: inherit;
      font-size: var(--fs-small, 0.875rem);
      font-weight: 600;
      color: var(--accent-primary, #0b6bcb);
      text-decoration: underline;
      text-underline-offset: 0.22em;
      cursor: pointer;
    }

    .link:hover {
      text-decoration-thickness: 2px;
    }

    .link:disabled {
      cursor: default;
      opacity: 0.6;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ForgotPasswordPageComponent {
  private readonly formBuilder = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);

  readonly form = this.formBuilder.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });
  protected readonly loading = signal(false);
  protected readonly sent = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly secondaryState = signal<'sent' | 'unavailable' | null>(null);
  protected readonly secondaryMask = signal('');

  protected submit(): void {
    if (this.form.invalid || this.loading()) {
      this.form.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.errorMessage.set(null);
    this.authService.requestPasswordReset(this.form.getRawValue()).subscribe({
      next: () => {
        this.loading.set(false);
        this.sent.set(true);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        if (error instanceof ApiError && error.slug === 'too-many-attempts') {
          const seconds = error.problem.retryAfterSeconds ?? 900;
          const minutes = Math.ceil(seconds / 60);
          this.errorMessage.set(
            `Ya pediste varios reintentos. Probá de nuevo en ${minutes} minutos.`,
          );
        } else {
          this.errorMessage.set('No pudimos procesar el pedido. Probá de nuevo en un momento.');
        }
      },
    });
  }

  protected sendSecondary(): void {
    if (this.form.invalid || this.loading()) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.errorMessage.set(null);
    this.authService.requestSecondaryPasswordReset(this.form.getRawValue()).subscribe({
      next: response => {
        this.loading.set(false);
        if (response.sent) {
          this.secondaryMask.set(response.maskedEmail ?? '');
          this.secondaryState.set('sent');
          return;
        }
        this.secondaryState.set('unavailable');
      },
      error: () => {
        this.loading.set(false);
        this.toast.error(this.i18n.t('auth.passwordReset.httpError'));
      },
    });
  }
}
