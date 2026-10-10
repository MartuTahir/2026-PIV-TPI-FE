import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { AuthService } from '../../../../core/auth/auth.service';
import { GoogleButtonComponent } from '../../../../core/google/google-button.component';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ApiError } from '../../../../core/models/problem-details.model';
import { ToastService } from '../../../../core/services/toast.service';
import { safeReturnUrl } from '../../../../core/utils/safe-return-url';

const ERROR_KEYS: Record<string, string> = {
  'google-not-linked': 'auth.google.errors.notLinked',
  'invalid-google-credential': 'auth.google.errors.invalidCredential',
  'google-unavailable': 'auth.google.errors.unavailable',
  'google-email-unusable': 'auth.google.errors.emailUnusable',
  'too-many-attempts': 'auth.google.errors.tooManyAttempts',
};

/**
 * "Continue with Google". It is its own component and is not part of the
 * password form: it only exchanges Google's token for a session. A Google that
 * is not linked does not create an account; the person is told to link it from
 * the profile. It never opens the code screen.
 */
@Component({
  selector: 'app-google-login',
  standalone: true,
  imports: [GoogleButtonComponent, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="google">
      <p class="or" aria-hidden="true">{{ 'auth.google.or' | t }}</p>
      <app-google-button
        [label]="'auth.google.continue' | t"
        gisText="continue_with"
        [busy]="loading()"
        (credential)="signIn($event)"
        (unavailable)="onUnavailable()"
      />
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .google {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      margin-top: 1rem;
    }

    .or {
      margin: 0;
      text-align: center;
      color: var(--tpi-text-secondary);
    }
  `,
})
export class GoogleLoginComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);

  protected readonly loading = signal(false);

  protected signIn(credential: string): void {
    if (this.loading()) return;
    this.loading.set(true);
    this.auth.loginWithGoogle(credential).subscribe({
      next: () => {
        this.loading.set(false);
        const target = safeReturnUrl(this.route.snapshot.queryParamMap.get('returnUrl'));
        void this.router.navigateByUrl(target ?? '/dashboard');
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  protected onUnavailable(): void {
    this.toast.error(this.i18n.t(ERROR_KEYS['google-unavailable']));
  }

  private fail(error: unknown): void {
    this.loading.set(false);
    // `pending-account` is not shown here: the interceptor already opens /account-pending.
    if (error instanceof ApiError && error.slug === 'pending-account') return;
    const slug = error instanceof ApiError ? error.slug : null;
    const key = (slug ? ERROR_KEYS[slug] : undefined) ?? 'auth.google.errors.unknown';
    const seconds = error instanceof ApiError ? error.problem.retryAfterSeconds : undefined;
    const wait =
      slug === 'too-many-attempts' && seconds !== undefined
        ? ` ${this.i18n.t('auth.login.errors.retryIn', { seconds })}`
        : '';
    this.toast.error(this.i18n.t(key) + wait);
  }
}
