import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnDestroy,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { GenericButton, GenericCallout, GenericInput } from '@2026-p4-fe/ui';

import { AuthService } from '../../../../core/auth/auth.service';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ApiError } from '../../../../core/models/problem-details.model';
import { LoginFlowState } from '../../../../core/services/login-flow-state.service';
import { AuthCardHead } from '../../ui/auth-card-head/auth-card-head';
import { AuthStageController } from '../../ui/auth-stage/auth-stage.controller';

const CHALLENGE_TTL_SECONDS = 5 * 60;
/** How long the success step stays on screen before entering the app (matches the CSS). */
const DONE_MS = 1200;
/** How long the mascot looks startled after a wrong code. */
const OOPS_MS = 700;

/** Masks the local part of an email, keeping its first character: `a•••@frc.utn.edu.ar`. */
function maskEmail(email: string): string {
  const [user = '', domain = ''] = email.split('@');
  if (!user || !domain) return email;
  return `${user[0]}${'•'.repeat(Math.max(3, user.length - 1))}@${domain}`;
}

/** Verification-code step of the login flow. */
@Component({
  selector: 'app-verify-2fa-page',
  standalone: true,
  imports: [GenericButton, GenericCallout, GenericInput, FormsModule, TPipe, AuthCardHead],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './verify-2fa-page.component.html',
  styleUrl: './verify-2fa-page.component.css',
})
export class Verify2faPageComponent implements OnInit, OnDestroy {
  private readonly authService = inject(AuthService);
  private readonly loginFlowState = inject(LoginFlowState);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nPort);
  private readonly stage = inject(AuthStageController, { optional: true });

  protected readonly maskedEmail = maskEmail(this.loginFlowState.pending()?.email ?? '');
  protected readonly code = signal('');
  protected readonly loading = signal(false);
  protected readonly done = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly secondsLeft = signal(CHALLENGE_TTL_SECONDS);

  private intervalId?: ReturnType<typeof setInterval>;
  private doneTimer?: ReturnType<typeof setTimeout>;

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
        this.errorMessage.set(this.i18n.t('auth.verify.errors.expired'));
      }
    }, 1000);
  }

  ngOnDestroy(): void {
    clearInterval(this.intervalId);
    clearTimeout(this.doneTimer);
  }

  protected readonly formattedCountdown = computed(() => {
    const total = this.secondsLeft();
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  });

  updateCode(value: string): void {
    const sanitizedCode = value.replace(/\D/g, '').slice(0, 6);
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
        clearInterval(this.intervalId);
        this.done.set(true);
        this.stage?.react('happy');
        this.doneTimer = setTimeout(() => void this.router.navigateByUrl(target), DONE_MS);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.stage?.react('oops', OOPS_MS);
        if (error instanceof ApiError) {
          if (error.slug === 'invalid-code') {
            this.errorMessage.set(this.i18n.t('auth.verify.errors.invalid'));
          } else if (error.slug === 'too-many-attempts') {
            this.errorMessage.set(
              this.i18n.t('auth.verify.errors.tooManyAttempts', {
                seconds: error.problem.retryAfterSeconds ?? 60,
              }),
            );
          } else {
            this.errorMessage.set(error.message);
          }
        } else {
          this.errorMessage.set(this.i18n.t('auth.verify.errors.network'));
        }
      },
    });
  }

  backToLogin(): void {
    const goBack = (): void => {
      this.loginFlowState.clear();
      void this.router.navigateByUrl('/login');
    };
    if (this.stage) this.stage.turn(goBack);
    else goBack();
  }
}
