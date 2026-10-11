import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { retry } from 'rxjs';

import { GenericButton } from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { ApiError } from '../../../../core/models/problem-details.model';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import {
  GITHUB_EMAIL_MISMATCH_SLUG,
  githubEmailMismatchMessage,
  githubEmailMismatchOf,
  providerAccountTakenMessage,
  providerAlreadyLinkedMessage,
} from '../../data-access/git-link-errors';
import { GitLinkProvider, GitLinkService } from '../../data-access/git-link.service';

/** The interceptor already sent the person to /login. Do not override that. */
const SESSION_ENDED = new Set<string>([
  'session-closed',
  'session-superseded',
  'not-authenticated',
]);

@Component({
  selector: 'app-git-link-callback-page',
  standalone: true,
  imports: [GenericButton],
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

  /**
   * U8 `github-email-mismatch`: the GitHub email does not match the account's.
   * Shown inline, with a retry that starts the OAuth flow again, instead of the
   * one-shot notice the other callback errors leave on the providers list.
   */
  protected readonly mismatchMessage = signal<string | null>(null);
  protected readonly retrying = signal(false);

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
      'provider-already-linked': providerAlreadyLinkedMessage(name),
      'provider-account-taken': providerAccountTakenMessage(name),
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
          this.refreshAndLeaveOnboarding();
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
        if (error instanceof ApiError && error.slug === GITHUB_EMAIL_MISMATCH_SLUG) {
          this.mismatchMessage.set(
            githubEmailMismatchMessage(githubEmailMismatchOf(error.problem)),
          );
          return;
        }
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

  /**
   * A successful callback is not proof that onboarding closed: the tour may
   * still be missing. Refresh /me and leave for home only when the backend
   * already cleared first_login.
   */
  private refreshAndLeaveOnboarding(): void {
    // One quick retry: a transient failure must not leave the claims stale after the
    // link already closed the gate on the backend.
    this.authService
      .refresh()
      .pipe(retry({ count: 1, delay: 1000 }))
      .subscribe({
        next: () => this.leaveOnboarding(),
        error: () => void this.router.navigateByUrl('/onboarding'),
      });
  }

  private leaveOnboarding(): void {
    if (this.tokenStore.onboardingPending()) {
      void this.router.navigateByUrl('/onboarding');
      return;
    }
    void this.router.navigateByUrl('/dashboard');
  }

  /** Restarts the OAuth flow after a mismatch, with a fresh single-use code. */
  protected retry(): void {
    if (this.retrying()) return;
    this.retrying.set(true);
    const backTo = this.returnTo();
    this.gitLinks.start(this.provider).subscribe({
      next: response => {
        this.gitLinks.rememberReturn(backTo);
        this.gitLinks.rememberProvider(this.provider);
        this.redirectTo(response.authorizationUrl);
      },
      error: () => {
        this.retrying.set(false);
        this.fail('No pudimos reiniciar la vinculación. Probá de nuevo.');
      },
    });
  }

  /** Overridable seam so specs never navigate the jsdom window. */
  protected redirectTo(url: string): void {
    window.location.assign(url);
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
