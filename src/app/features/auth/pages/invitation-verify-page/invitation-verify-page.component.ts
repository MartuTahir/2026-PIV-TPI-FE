import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnDestroy,
  OnInit,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';

import { GenericButton, GenericCallout, GenericInput } from '@2026-p4-fe/ui';

import { ApiError } from '../../../../core/models/problem-details.model';
import { authScopedPath } from '../../../../core/auth/auth-navigation.util';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { CodeFieldDirective } from '../../../../core/ui/code-field/code-field.directive';
import {
  VERIFICATION_CODE,
  VERIFICATION_CODE_CHAR,
  VERIFICATION_CODE_LENGTH,
} from '../../../../core/utils/verification-code';
import { InvitationFlowState } from '../../data-access/invitation-flow-state.service';
import {
  invitationErrorMessage,
  isFatalInvitationError,
} from '../../data-access/invitation-errors';
import { InvitationService } from '../../data-access/invitation.service';
import { AuthShell } from '../../ui/auth-shell/auth-shell';

/** Seconds the resend button stays locked after asking for a new code. */
const RESEND_COOLDOWN_SECONDS = 30;

/**
 * Email-code step of the invitation flow, tied to the invitation token
 * instead of a login challenge, with an explicit resend action. It reuses
 * the shared auth shell so it stays visually in line with its neighbours.
 */
@Component({
  selector: 'app-invitation-verify-page',
  standalone: true,
  imports: [AuthShell, CodeFieldDirective, GenericButton, GenericCallout, GenericInput, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-auth-shell [title]="'invitation.verify.title' | t" [subtitle]="subtitle()">
      <generic-input
        [label]="'invitation.verify.code' | t"
        type="tel"
        [appCodeField]="codeChar"
        [maxlength]="codeLength"
        class="verification-code"
        [value]="code()"
        [disabled]="loading() || fatal()"
        (valueChange)="updateCode($event)"
      />

      @if (resentMessage()) {
        <p class="resent" role="status">{{ resentMessage() }}</p>
      }

      @if (errorMessage()) {
        <generic-callout tone="danger">{{ errorMessage() }}</generic-callout>
      }

      <div class="actions">
        <generic-button
          type="button"
          variant="primary"
          [disabled]="!codeComplete() || loading() || fatal()"
          (click)="submit()"
        >
          {{ (loading() ? 'invitation.verify.verifying' : 'invitation.verify.verify') | t }}
        </generic-button>
        <generic-button
          type="button"
          variant="ghost"
          [disabled]="resending() || resendCooldown() > 0 || fatal()"
          (click)="resend()"
        >
          @if (resending()) {
            {{ 'invitation.verify.resending' | t }}
          } @else if (resendCooldown() > 0) {
            {{ 'invitation.verify.resendIn' | t: { seconds: resendCooldown() } }}
          } @else {
            {{ 'invitation.verify.resend' | t }}
          }
        </generic-button>
        @if (fatal()) {
          <generic-button type="button" variant="ghost" (click)="backToLogin()">
            {{ 'invitation.verify.goToLogin' | t }}
          </generic-button>
        }
      </div>
    </app-auth-shell>
  `,
  styleUrl: './invitation-verify-page.component.css',
})
export class InvitationVerifyPageComponent implements OnInit, OnDestroy {
  private readonly flow = inject(InvitationFlowState);
  private readonly invitationService = inject(InvitationService);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);

  protected readonly email = computed(() => this.flow.peek()?.email ?? '');
  protected readonly subtitle = computed(() => {
    const email = this.email();
    this.i18n.lang();
    return email
      ? this.i18n.t('invitation.verify.subtitleWithEmail', { email })
      : this.i18n.t('invitation.verify.subtitle');
  });
  protected readonly code = signal('');
  protected readonly codeLength = VERIFICATION_CODE_LENGTH;
  protected readonly codeChar = VERIFICATION_CODE_CHAR;
  protected readonly codeComplete = computed(() => VERIFICATION_CODE.test(this.code()));
  protected readonly loading = signal(false);
  protected readonly resending = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly resentMessage = signal<string | null>(null);
  protected readonly resendCooldown = signal(0);
  /** A spent or locked invitation can no longer succeed from this screen. */
  protected readonly fatal = signal(false);

  private intervalId?: ReturnType<typeof setInterval>;

  ngOnInit(): void {
    if (!this.flow.token()) {
      void this.router.navigateByUrl(authScopedPath(this.router, 'invitation'));
    }
  }

  ngOnDestroy(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
    }
  }

  /** Keeps the code typed or pasted; the field only lets digits in. The user submits explicitly. */
  updateCode(value: string): void {
    this.code.set(value);
  }

  submit(): void {
    const token = this.flow.token();
    if (!token || !this.codeComplete() || this.loading() || this.fatal()) return;

    this.errorMessage.set(null);
    this.resentMessage.set(null);
    this.loading.set(true);
    this.invitationService.verifyOtp(token, this.code()).subscribe({
      next: () => {
        this.loading.set(false);
        void this.router.navigateByUrl(authScopedPath(this.router, 'invitation/redeem'));
      },
      error: (error: unknown) => {
        this.loading.set(false);
        if (error instanceof ApiError && error.slug === 'too-many-attempts') {
          const seconds = error.problem.retryAfterSeconds ?? 60;
          this.errorMessage.set(this.i18n.t('invitation.verify.tooManyAttempts', { seconds }));
          return;
        }
        if (isFatalInvitationError(error)) {
          this.fatal.set(true);
        }
        this.errorMessage.set(
          invitationErrorMessage(error, this.i18n.t('invitation.verify.verifyFailed'), this.i18n),
        );
      },
    });
  }

  resend(): void {
    const token = this.flow.token();
    if (!token || this.resending() || this.resendCooldown() > 0 || this.fatal()) return;

    this.errorMessage.set(null);
    this.resentMessage.set(null);
    this.resending.set(true);
    this.invitationService.resendOtp(token).subscribe({
      next: () => {
        this.resending.set(false);
        this.resentMessage.set(this.i18n.t('invitation.verify.resent'));
        this.startCooldown();
      },
      error: (error: unknown) => {
        this.resending.set(false);
        if (isFatalInvitationError(error)) {
          this.fatal.set(true);
        }
        this.errorMessage.set(
          invitationErrorMessage(error, this.i18n.t('invitation.verify.resendFailed'), this.i18n),
        );
      },
    });
  }

  backToLogin(): void {
    this.flow.clear();
    void this.router.navigateByUrl(authScopedPath(this.router, 'login'));
  }

  private startCooldown(): void {
    this.resendCooldown.set(RESEND_COOLDOWN_SECONDS);
    if (this.intervalId) {
      clearInterval(this.intervalId);
    }
    this.intervalId = setInterval(() => {
      this.resendCooldown.update(seconds => {
        if (seconds <= 1) {
          if (this.intervalId) {
            clearInterval(this.intervalId);
            this.intervalId = undefined;
          }
          return 0;
        }
        return seconds - 1;
      });
    }, 1000);
  }
}
