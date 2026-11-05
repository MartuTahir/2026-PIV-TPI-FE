import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { GenericButton, GenericButtonStyle } from '@2026-p4-fe/ui';
import { TPipe } from '../../../../core/i18n';
import { AuthShell } from '../../ui/auth-shell/auth-shell';
import { AuthService } from '../../../../core/auth/auth.service';
import { authScopedPath } from '../../../../core/auth/auth-navigation.util';
import { ApiError } from '../../../../core/models/problem-details.model';

type Status = 'idle' | 'loading' | 'success' | 'error';

@Component({
  selector: 'app-activate-page',
  standalone: true,
  imports: [AuthShell, GenericButton, GenericButtonStyle, RouterLink, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './activate-page.component.html',
  styleUrl: './activate-page.component.css',
})
export class ActivatePageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly loginUrl = authScopedPath(this.router, 'login');
  protected readonly resendActivationUrl = authScopedPath(this.router, 'resend-activation');

  protected readonly token = this.route.snapshot.queryParamMap.get('token') ?? '';
  protected readonly status = signal<Status>(this.token ? 'idle' : 'error');
  /** i18n key of the error shown, so it follows the language if it changes. */
  protected readonly errorKey = signal<string>(
    this.token ? 'auth.activate.errors.failed' : 'auth.activate.errors.noToken',
  );

  /** A failure that is not about the link (network, server) can be retried with the same token. */
  protected readonly canRetry = computed(
    () => !!this.token && this.errorKey() === 'auth.activate.errors.failed',
  );

  // Deliberately NOT triggered from ngOnInit: mail scanners (Safe Links,
  // Proofpoint) pre-visit links and would burn the token before the student
  // ever clicks it. Activation only happens on an explicit click.
  activate(): void {
    if (!this.token || this.status() === 'loading') return;
    this.status.set('loading');
    this.authService.activate({ token: this.token }).subscribe({
      next: () => this.status.set('success'),
      error: (error: unknown) => {
        this.status.set('error');
        if (error instanceof ApiError && error.slug === 'invalid-link') {
          this.errorKey.set('auth.activate.errors.invalidLink');
        } else {
          this.errorKey.set('auth.activate.errors.failed');
        }
      },
    });
  }

  goLogin(): void {
    void this.router.navigateByUrl(this.loginUrl);
  }
}
