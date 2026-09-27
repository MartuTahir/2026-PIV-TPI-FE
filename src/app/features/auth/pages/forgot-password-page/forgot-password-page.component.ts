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
  GenericText,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { ApiError } from '../../../../core/models/problem-details.model';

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
    GenericText,
    GenericTitle,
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
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ForgotPasswordPageComponent {
  private readonly formBuilder = inject(FormBuilder);
  private readonly authService = inject(AuthService);

  protected readonly form = this.formBuilder.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });
  protected readonly loading = signal(false);
  protected readonly sent = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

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
}
