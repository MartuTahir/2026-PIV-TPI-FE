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

import { GenericButton, GenericInput } from '@2026-p4-fe/ui';

import { ApiError } from '../../../../core/models/problem-details.model';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { InvitationFlowState } from '../../data-access/invitation-flow-state.service';
import { invitationErrorMessage } from '../../data-access/invitation-errors';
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
  imports: [AuthShell, GenericButton, GenericInput, TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-auth-shell [title]="'invitation.verify.title' | t" [subtitle]="subtitle()">
      <generic-input
        [label]="'invitation.verify.code' | t"
        type="tel"
        class="verification-code"
        [value]="code()"
        [disabled]="loading() || fatal()"
        (valueChange)="updateCode($event)"
      />

      @if (resentMessage()) {
        <p class="resent" role="status">{{ resentMessage() }}</p>
      }

      @if (errorMessage()) {
        <div class="alert" role="alert">{{ errorMessage() }}</div>
      }

      <div class="actions">
        <generic-button
          type="button"
          variant="primary"
          [disabled]="code().length !== 6 || loading() || fatal()"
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
  styles: `
    .resent {
      margin: 1rem 0 0;
      color: var(--tpi-text-secondary, #666);
    }

    .verification-code {
      display: block;
      margin: 1.5rem 0 1rem;
    }

    .alert {
      margin: 1rem 0;
      padding: 0.75rem 1rem;
      color: var(--tpi-danger, #b42318);
      background: color-mix(in srgb, currentcolor 10%, transparent);
      border-radius: 0.5rem;
    }

    /* Side by side and centered; they wrap onto a new line when the card is too narrow. */
    .actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 0.75rem;
      margin-top: 1.5rem;
    }
  `,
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
      void this.router.navigateByUrl('/invitation');
    }
  }

  ngOnDestroy(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
    }
  }

  /** Keeps the last six digits typed or pasted; the user submits explicitly. */
  updateCode(value: string): void {
    const sanitized = value.replace(/\D/g, '').slice(0, 6);
    this.code.set(sanitized);
  }

  submit(): void {
    const token = this.flow.token();
    if (!token || this.code().length !== 6 || this.loading() || this.fatal()) return;

    this.errorMessage.set(null);
    this.resentMessage.set(null);
    this.loading.set(true);
    this.invitationService.verifyOtp(token, this.code()).subscribe({
      next: () => {
        this.loading.set(false);
        void this.router.navigateByUrl('/invitation/redeem');
      },
      error: (error: unknown) => {
        this.loading.set(false);
        if (error instanceof ApiError && error.slug === 'too-many-attempts') {
          const seconds = error.problem.retryAfterSeconds ?? 60;
          this.errorMessage.set(this.i18n.t('invitation.verify.tooManyAttempts', { seconds }));
          return;
        }
        if (
          error instanceof ApiError &&
          (error.slug === 'invalid-invitation' || error.slug === 'invitation-locked')
        ) {
          this.fatal.set(true);
        }
        this.errorMessage.set(
          invitationErrorMessage(error, this.i18n.t('invitation.verify.verifyFailed')),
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
        if (
          error instanceof ApiError &&
          (error.slug === 'invalid-invitation' || error.slug === 'invitation-locked')
        ) {
          this.fatal.set(true);
        }
        this.errorMessage.set(
          invitationErrorMessage(error, this.i18n.t('invitation.verify.resendFailed')),
        );
      },
    });
  }

  backToLogin(): void {
    this.flow.clear();
    void this.router.navigateByUrl('/login');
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
