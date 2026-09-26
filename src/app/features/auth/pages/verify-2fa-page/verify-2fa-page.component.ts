import {
  ChangeDetectionStrategy,
  Component,
  inject,
  OnDestroy,
  OnInit,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';

import { GenericButton } from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { ApiError } from '../../../../core/models/problem-details.model';
import { LoginFlowState } from '../../../../core/services/login-flow-state.service';

const CHALLENGE_TTL_SECONDS = 5 * 60;

/** Verification-code step of the login flow. */
@Component({
  selector: 'app-verify-2fa-page',
  standalone: true,
  imports: [GenericButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './verify-2fa-page.component.html',
  styles: `
    .auth-page {
      min-height: 100vh;
      display: grid;
      place-items: center;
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
    .countdown {
      color: var(--tpi-text-secondary, #666);
    }
    .verification-code {
      width: 100%;
      margin: 1.5rem 0 1rem;
      padding: 0.85rem;
      text-align: center;
      font: 700 1.5rem/1 monospace;
      letter-spacing: 0.75rem;
      border-radius: 0.5rem;
    }
    .verification-code:focus-visible {
      outline: 2px solid var(--tpi-primary, #0056b3);
      outline-offset: 2px;
    }
    .alert {
      margin: 1rem 0;
      padding: 0.75rem 1rem;
      color: var(--tpi-danger, #b42318);
      background: color-mix(in srgb, currentColor 10%, transparent);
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
export class Verify2faPageComponent implements OnInit, OnDestroy {
  private readonly authService = inject(AuthService);
  private readonly loginFlowState = inject(LoginFlowState);
  private readonly router = inject(Router);

  protected readonly email = this.loginFlowState.pending()?.email ?? '';
  protected readonly code = signal('');
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly secondsLeft = signal(CHALLENGE_TTL_SECONDS);

  private intervalId?: ReturnType<typeof setInterval>;

  ngOnInit(): void {
    if (!this.loginFlowState.pending()) {
      void this.router.navigateByUrl('/login');
      return;
    }

    this.intervalId = setInterval(() => {
      this.secondsLeft.update(seconds => Math.max(seconds - 1, 0));
      if (this.secondsLeft() === 0) {
        clearInterval(this.intervalId);
        this.intervalId = undefined;
        this.errorMessage.set('El código venció. Volvé a iniciar sesión para pedir uno nuevo.');
      }
    }, 1000);
  }

  ngOnDestroy(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
    }
  }

  protected get formattedCountdown(): string {
    const minutes = Math.floor(this.secondsLeft() / 60);
    const seconds = this.secondsLeft() % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  }

  updateCode(event: Event): void {
    const input = event.target as HTMLInputElement;
    const sanitizedCode = input.value.replace(/\D/g, '').slice(0, 6);
    input.value = sanitizedCode;
    this.code.set(sanitizedCode);
    if (sanitizedCode.length === 6) {
      this.submit();
    }
  }

  submit(): void {
    const pending = this.loginFlowState.pending();
    if (!pending || this.code().length !== 6 || this.loading() || this.secondsLeft() === 0) {
      return;
    }

    this.errorMessage.set(null);
    this.loading.set(true);
    this.authService.verify2fa({ challengeId: pending.challengeId, code: this.code() }).subscribe({
      next: () => {
        this.loading.set(false);
        const target = pending.returnUrl ?? '/dashboard';
        this.loginFlowState.clear();
        void this.router.navigateByUrl(target);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        if (error instanceof ApiError) {
          if (error.slug === 'invalid-code') {
            this.errorMessage.set('Código incorrecto o vencido.');
          } else if (error.slug === 'too-many-attempts') {
            this.errorMessage.set(
              `Demasiados intentos. Esperá ${error.problem.retryAfterSeconds ?? 60} segundos y volvé a iniciar sesión.`,
            );
          } else {
            this.errorMessage.set(error.problem.detail);
          }
        } else {
          this.errorMessage.set('No pudimos verificar el código. Probá de nuevo.');
        }
      },
    });
  }

  backToLogin(): void {
    this.loginFlowState.clear();
    void this.router.navigateByUrl('/login');
  }
}
