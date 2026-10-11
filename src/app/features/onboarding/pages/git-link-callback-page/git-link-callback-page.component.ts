import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../../../core/auth/auth.service';
import { GitLinkProvider, GitLinkService } from '../../data-access/git-link.service';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { ApiError } from '../../../../core/models/problem-details.model';

/** The interceptor already sent the person to /login. Do not override that. */
const SESSION_ENDED = new Set<string>([
  'session-closed',
  'session-superseded',
  'not-authenticated',
]);

@Component({
  selector: 'app-git-link-callback-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './git-link-callback-page.component.html',
  styleUrl: './git-link-callback-page.component.css',
})
export class GitLinkCallbackPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly gitLinks = inject(GitLinkService);
  private readonly tokenStore = inject(TokenStoreService);

  private readonly params = this.route.snapshot.queryParamMap;
  /** Set in the constructor from the echoed state, before the first render. */
  private provider: GitLinkProvider = 'GITHUB';
  private providerLabel = 'GitHub';

  constructor() {
    const providerError = this.params.get('error');
    const code = this.params.get('code') ?? '';
    const state = this.params.get('state') ?? '';
    this.provider = this.resolveProvider(state);
    this.providerLabel = this.provider === 'BITBUCKET' ? 'Bitbucket' : 'GitHub';
    if (providerError) {
      this.fail('Cancelaste la autorización. Podés volver a intentar.');
    } else if (!code || !state) {
      this.fail(this.copy()['invalid-link-state']);
    } else {
      this.complete(code, state);
    }
  }

  /**
   * Prefer the provider echoed in the OAuth state. sessionStorage does not
   * survive the Bitbucket redirect. A bare state still falls back to storage,
   * and a missing value stays GitHub.
   */
  private resolveProvider(state: string): GitLinkProvider {
    const stored = this.gitLinks.takeProvider();
    const marker = state.lastIndexOf('.');
    const suffix = marker >= 0 ? state.slice(marker + 1) : '';
    if (suffix === 'BITBUCKET' || suffix === 'GITHUB') return suffix;
    return stored;
  }

  private copy(): Record<string, string> {
    const name = this.providerLabel;
    return {
      'invalid-link-state': 'La vinculación venció o ya se usó. Volvé a intentar.',
      'link-user-mismatch': 'Esta vinculación la empezó otra sesión. Volvé a iniciar el proceso.',
      'provider-already-linked': `Ya tenés una cuenta de ${name} vinculada. Desvinculala primero si querés cambiarla.`,
      'provider-account-taken': `Esa cuenta de ${name} ya está vinculada a otro usuario.`,
      'provider-not-linked': `No hay una cuenta de ${name} para desvincular.`,
      'provider-not-supported': `${name} no está disponible ahora.`,
      'provider-unavailable': `${name} no respondió. Probá de nuevo en unos minutos.`,
    };
  }

  private complete(code: string, state: string): void {
    this.gitLinks.callback(this.provider, { code, state }).subscribe({
      next: () => {
        const backTo = this.returnTo();
        if (backTo === 'onboarding') {
          this.authService.refresh().subscribe({
            next: () => this.finishOnboarding(),
            error: () => this.finishOnboarding(),
          });
          return;
        }
        this.gitLinks.rememberNotice({
          kind: 'success',
          message: `Listo, vinculamos tu cuenta de ${this.providerLabel}.`,
        });
        void this.router.navigateByUrl('/profile');
      },
      error: (error: unknown) => {
        if (error instanceof ApiError && error.slug && SESSION_ENDED.has(error.slug)) return;
        if (error instanceof ApiError) {
          this.fail(
            error.slug && this.copy()[error.slug]
              ? this.copy()[error.slug]
              : 'No pudimos completar la vinculación. Probá de nuevo.',
          );
        } else {
          this.fail('No pudimos completar la vinculación. Probá de nuevo.');
        }
      },
    });
  }

  /** Refresh writes claims from /me and would put the gate back if it ran last. */
  private finishOnboarding(): void {
    this.authService.patchOnboardingClaims();
    void this.router.navigateByUrl('/dashboard');
  }

  private fail(message: string): void {
    this.leaveWithNotice('error', message);
  }

  /** The list on profile or onboarding shows the notice. No separate screen. */
  private leaveWithNotice(kind: 'success' | 'error', message: string): void {
    this.gitLinks.rememberNotice({ kind, message });
    const backTo = this.returnTo();
    void this.router.navigateByUrl(backTo === 'onboarding' ? '/onboarding' : '/profile');
  }

  private returnTo(): 'onboarding' | 'profile' {
    return (
      this.gitLinks.takeReturn() ?? (this.tokenStore.onboardingPending() ? 'onboarding' : 'profile')
    );
  }
}
