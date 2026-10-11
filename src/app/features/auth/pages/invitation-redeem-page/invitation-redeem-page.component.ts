import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';

import { GenericButton, GenericInput } from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { TokenStoreService } from '../../../../core/services/token-store.service';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { InvitationFlowState } from '../../data-access/invitation-flow-state.service';
import {
  invitationErrorMessage,
  isFatalInvitationError,
} from '../../data-access/invitation-errors';
import { InvitationService } from '../../data-access/invitation.service';
import { AuthShell } from '../../ui/auth-shell/auth-shell';

/**
 * Last student step: exchanges the cohort code for a real session (magic
 * link) and drops the account into the existing onboarding. A course service
 * outage answers 503 without spending an attempt, so the form stays usable
 * and the student can simply retry.
 */
@Component({
  selector: 'app-invitation-redeem-page',
  standalone: true,
  imports: [AuthShell, GenericButton, GenericInput, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-auth-shell
      [title]="'invitation.redeem.title' | t"
      [subtitle]="subtitle()"
      [maxWidth]="480"
    >
      <div class="field">
        <generic-input
          [label]="'invitation.redeem.code' | t"
          [placeholder]="'invitation.redeem.codePlaceholder' | t"
          [value]="code()"
          [disabled]="loading() || fatal() || sessionFailed()"
          (valueChange)="code.set($event)"
        />
        <p class="hint">{{ 'invitation.redeem.codeHint' | t }}</p>
      </div>

      @if (errorMessage()) {
        <div class="alert" role="alert">{{ errorMessage() }}</div>
      }

      @if (sessionFailed()) {
        <generic-button variant="primary" size="lg" class="submit" (click)="enterPlatform()">
          {{ 'invitation.redeem.retrySession' | t }}
        </generic-button>
      } @else if (fatal()) {
        <generic-button variant="ghost" size="lg" class="submit" (click)="backToLogin()">
          {{ 'invitation.redeem.goToLogin' | t }}
        </generic-button>
      } @else {
        <generic-button
          variant="primary"
          size="lg"
          class="submit"
          [disabled]="!code().trim() || loading()"
          (click)="submit()"
        >
          {{ (loading() ? 'invitation.redeem.joining' : 'invitation.redeem.join') | t }}
        </generic-button>
      }
    </app-auth-shell>
  `,
  styles: `
    .field {
      display: grid;
      gap: 0.375rem;
    }

    .hint {
      font-size: 0.75rem;
      color: var(--tpi-text-secondary, #666);
    }

    .alert {
      margin: 1rem 0;
      padding: 0.75rem 1rem;
      border-radius: 0.5rem;
      color: var(--tpi-danger, #b42318);
      background: color-mix(in srgb, currentcolor 10%, transparent);
    }

    .submit {
      display: block;
      width: 100%;
      margin-top: 0.75rem;
    }
  `,
})
export class InvitationRedeemPageComponent implements OnInit {
  private readonly flow = inject(InvitationFlowState);
  private readonly invitationService = inject(InvitationService);
  private readonly authService = inject(AuthService);
  private readonly tokenStore = inject(TokenStoreService);
  private readonly router = inject(Router);
  protected readonly i18n = inject(I18nPort);

  protected readonly peek = this.flow.peek;
  protected readonly courseName = computed(() => this.peek()?.courseName ?? '');
  protected readonly subtitle = computed(() => {
    this.i18n.lang();
    const courseName = this.courseName();
    return courseName
      ? this.i18n.t('invitation.redeem.courseSubtitle', { courseName })
      : this.i18n.t('invitation.redeem.subtitle');
  });
  protected readonly code = signal('');
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly fatal = signal(false);
  /** The code was redeemed (the token is spent) but the session could not be restored yet. */
  protected readonly sessionFailed = signal(false);

  ngOnInit(): void {
    if (!this.flow.token()) {
      void this.router.navigateByUrl('/invitation');
    }
  }

  submit(): void {
    const token = this.flow.token();
    const invitationCode = this.code().trim();
    if (!token || !invitationCode || this.loading() || this.fatal()) return;

    this.errorMessage.set(null);
    this.loading.set(true);
    this.invitationService.redeem(token, invitationCode).subscribe({
      next: () => {
        this.loading.set(false);
        this.enterPlatform();
      },
      error: (error: unknown) => {
        this.loading.set(false);
        if (isFatalInvitationError(error)) {
          this.fatal.set(true);
        }
        this.errorMessage.set(
          invitationErrorMessage(error, this.i18n.t('invitation.redeem.submitFailed')),
        );
      },
    });
  }

  backToLogin(): void {
    this.flow.clear();
    void this.router.navigateByUrl('/login');
  }

  /** The magic link already set the session cookies; restore the claims. */
  protected enterPlatform(): void {
    const kind = this.flow.peek()?.kind;
    this.sessionFailed.set(false);
    this.errorMessage.set(null);
    // restoreSession() never errors: on failure it clears the local session and
    // completes, so a missing session is what tells us it did not work.
    this.authService.restoreSession().subscribe({
      next: () =>
        this.tokenStore.isAuthenticated() ? this.afterSession(kind) : this.keepForRetry(),
      error: () => this.keepForRetry(),
    });
  }

  /** The token is already spent: keep the flow so the student can retry restoring the session. */
  private keepForRetry(): void {
    this.sessionFailed.set(true);
    this.errorMessage.set(this.i18n.t('invitation.redeem.sessionFailed'));
  }

  private afterSession(kind: string | undefined): void {
    this.flow.clear();
    // A brand-new account is gated by onboarding: the auth interceptor has
    // already sent the browser there and must not be overridden.
    if (!this.router.url.startsWith('/invitation')) return;
    void this.router.navigateByUrl(kind === 'EXISTING' ? '/dashboard' : '/onboarding');
  }
}
