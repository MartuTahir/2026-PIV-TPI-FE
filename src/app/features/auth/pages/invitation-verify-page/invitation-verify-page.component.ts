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

import { GenericButton, GenericInput, GenericTitle } from '@2026-p4-fe/ui';

import { ApiError } from '../../../../core/models/problem-details.model';
import { InvitationFlowState } from '../../data-access/invitation-flow-state.service';
import { invitationErrorMessage } from '../../data-access/invitation-errors';
import { InvitationService } from '../../data-access/invitation.service';

/** Seconds the resend button stays locked after asking for a new code. */
const RESEND_COOLDOWN_SECONDS = 30;

/**
 * Email-code step of the invitation flow, tied to the invitation token
 * instead of a login challenge, with an explicit resend action.
 */
@Component({
  selector: 'app-invitation-verify-page',
  standalone: true,
  imports: [GenericButton, GenericInput, GenericTitle],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="auth-page">
      <section class="auth-card" aria-labelledby="invitation-code-title">
        <generic-title id="invitation-code-title" [level]="1">Revisá tu email</generic-title>
        <p class="subtitle">
          Te enviamos un código de seis dígitos
          @if (email()) {
            a
            <strong>{{ email() }}</strong>
          }
        </p>

        <generic-input
          label="Código de verificación"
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
            variant="cyan"
            [disabled]="code().length !== 6 || loading() || fatal()"
            (click)="submit()"
          >
            {{ loading() ? 'Verificando...' : 'Verificar código' }}
          </generic-button>
          <generic-button
            type="button"
            variant="ghost"
            [disabled]="resending() || resendCooldown() > 0 || fatal()"
            (click)="resend()"
          >
            @if (resending()) {
              Reenviando...
            } @else if (resendCooldown() > 0) {
              Reenviar en {{ resendCooldown() }} s
            } @else {
              Reenviar código
            }
          </generic-button>
          @if (fatal()) {
            <generic-button type="button" variant="ghost" (click)="backToLogin()">
              Ir al inicio de sesión
            </generic-button>
          }
        </div>
      </section>
    </main>
  `,
  styles: `
    .auth-page {
      display: grid;
      place-items: center;
      min-height: 100vh;
      padding: 2rem 1rem;
      background: var(--tpi-bg, #fafafa);
    }

    .auth-card {
      width: min(100%, 28rem);
      padding: 2rem;
      text-align: center;
      border: 1px solid var(--tpi-border, #ddd);
      border-radius: 1rem;
      background: var(--tpi-surface, #fff);
      box-shadow: 0 1rem 2.5rem rgb(0 0 0 / 10%);
    }

    .subtitle,
    .resent {
      color: var(--tpi-text-secondary, #666);
    }

    .resent {
      margin: 1rem 0 0;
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

    .actions {
      display: grid;
      gap: 0.75rem;
      margin-top: 1.5rem;
    }

    generic-button {
      width: 100%;
    }
  `,
})
export class InvitationVerifyPageComponent implements OnInit, OnDestroy {
  private readonly flow = inject(InvitationFlowState);
  private readonly invitationService = inject(InvitationService);
  private readonly router = inject(Router);

  protected readonly email = computed(() => this.flow.peek()?.email ?? '');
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
          this.errorMessage.set(
            `Demasiados intentos. Esperá ${seconds} segundos y probá de nuevo.`,
          );
          return;
        }
        if (
          error instanceof ApiError &&
          (error.slug === 'invalid-invitation' || error.slug === 'invitation-locked')
        ) {
          this.fatal.set(true);
        }
        this.errorMessage.set(
          invitationErrorMessage(error, 'No pudimos verificar el código. Probá de nuevo.'),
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
        this.resentMessage.set('Te enviamos un código nuevo. Revisá tu email.');
        this.startCooldown();
      },
      error: (error: unknown) => {
        this.resending.set(false);
        this.errorMessage.set(
          invitationErrorMessage(error, 'No pudimos reenviar el código. Probá de nuevo.'),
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
