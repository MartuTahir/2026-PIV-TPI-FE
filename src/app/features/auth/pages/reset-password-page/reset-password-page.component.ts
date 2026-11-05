import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericCard,
  GenericInput,
  GenericProgress,
  GenericText,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { authScopedPath } from '../../../../core/auth/auth-navigation.util';
import { specificErrorMessage } from '../../../../core/http/user-error-message';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ApiError } from '../../../../core/models/problem-details.model';
import { AuthPrefs } from '../../ui/auth-prefs/auth-prefs';
import { PasswordStrength } from '../../ui/password-strength/password-strength';

function passwordsMatch(group: {
  value: { newPassword: string; confirmPassword: string };
}): ValidationErrors | null {
  return group.value.newPassword.trim() === group.value.confirmPassword.trim()
    ? null
    : { mismatch: true };
}

@Component({
  selector: 'app-reset-password-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    AuthPrefs,
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericCard,
    GenericInput,
    PasswordStrength,
    GenericProgress,
    GenericText,
    GenericTitle,
    TPipe,
  ],
  templateUrl: './reset-password-page.component.html',
  styleUrl: './reset-password-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResetPasswordPageComponent {
  private readonly formBuilder = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly loginUrl = authScopedPath(this.router, 'login');
  protected readonly forgotPasswordUrl = authScopedPath(this.router, 'forgot-password');
  private readonly i18n = inject(I18nPort);

  protected readonly token = this.route.snapshot.queryParamMap.get('token') ?? '';
  protected readonly newPassword = signal('');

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
    this.token ? null : this.i18n.t('auth.resetPassword.errors.invalidToken'),
  );
  /** The link is missing, used or expired: the only way on is asking for a new one. */
  protected readonly linkUnusable = signal(!this.token);

  protected updateNewPassword(value: string): void {
    this.newPassword.set(value);
    this.form.controls.newPassword.setValue(value);
  }

  protected submit(): void {
    this.form.controls.newPassword.setValue(this.form.controls.newPassword.value.trim());
    this.form.controls.confirmPassword.setValue(this.form.controls.confirmPassword.value.trim());
    this.newPassword.set(this.form.controls.newPassword.value);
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
            this.linkUnusable.set(true);
            this.errorMessage.set(this.i18n.t('auth.resetPassword.errors.expiredLink'));
          } else if (error instanceof ApiError && error.slug === 'validation') {
            // The form already checked length, case and digits: the backend names the rule that
            // still failed (too common...), which says more than the policy text.
            this.errorMessage.set(
              specificErrorMessage(error, this.i18n) ??
                this.i18n.t('auth.resetPassword.errors.policy'),
            );
          } else {
            this.errorMessage.set(this.i18n.t('auth.resetPassword.errors.generic'));
          }
        },
      });
  }

  protected goLogin(): void {
    void this.router.navigateByUrl(this.loginUrl);
  }
}
