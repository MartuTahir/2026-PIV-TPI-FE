import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';

import {
  GenericButton,
  GenericButtonStyle,
  GenericCallout,
  GenericInput,
  GenericModal,
  GenericOtpInput,
} from '@2026-p4-fe/ui';

import { RouterLink } from '@angular/router';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { TPipe } from '../../../../core/i18n';
import {
  CODE_LIFETIME_MINUTES,
  CodeRequestError,
  PrivacyVerificationService,
  type CodeDelivery,
} from '../../data-access/privacy-verification.service';
import type { StrongConfirmation } from '../../data-access/privacy.models';

type Step = 'password' | 'code';

/**
 * The one double confirmation of every ARCO action, in two clear steps: 1) the password, which asks
 * for the verification code (mailed, or the authenticator app when the person has one), and 2) the
 * code, plus typing the scope for irreversible actions. The code lasts 5 minutes and can be sent
 * again; a code works only once.
 *
 * Focus stays inside while open but Escape or Cancel always leaves (no keyboard trap, WCAG 2.1.2),
 * and the kit modal announces the dialog to a screen reader. The dialog owns no action: the caller
 * sends \`confirmed\` and reports a failure back through \`error\`, so the dialog stays open to retry.
 * The password and the code are cleared whenever it closes.
 */
@Component({
  selector: 'app-strong-confirmation-dialog',
  standalone: true,
  imports: [
    GenericButton,
    GenericButtonStyle,
    GenericCallout,
    GenericInput,
    GenericModal,
    GenericOtpInput,
    OverlayFocusDirective,
    RouterLink,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <generic-modal
      size="sm"
      [tone]="destructive() ? 'danger' : 'primary'"
      [open]="open()"
      [title]="title()"
      [subtitle]="(step() === 'password' ? 'privacy.confirm.step1' : 'privacy.confirm.step2') | t"
      [dismissable]="!busy() && !sending()"
      (closed)="cancelled.emit()"
    >
      @if (message()) {
        <p class="lead">{{ message() }}</p>
      }

      @if (step() === 'password') {
        <div class="form">
          <p class="hint">{{ 'privacy.confirm.step1Lead' | t }}</p>
          <generic-input
            type="password"
            autocomplete="current-password"
            [label]="'privacy.confirm.password' | t"
            [required]="true"
            [disabled]="sending()"
            [value]="password()"
            (valueChange)="password.set($event)"
          />
        </div>
      } @else {
        @if (needsApp()) {
          <generic-callout
            tone="warning"
            [live]="true"
            [title]="'privacy.confirm.totpRequiredTitle' | t"
          >
            <p>{{ 'privacy.confirm.totpRequired' | t }}</p>
            <a
              genericButton
              variant="secondary"
              size="sm"
              routerLink="/profile"
              [queryParams]="{ tab: 'security' }"
              (click)="cancelled.emit()"
            >
              {{ 'privacy.confirm.totpRequiredLink' | t }}
            </a>
          </generic-callout>
        } @else {
          <div class="form">
            @if (expired()) {
              <generic-callout tone="warning" [live]="true">
                {{ 'privacy.confirm.expired' | t }}
              </generic-callout>
            } @else if (delivery()?.method === 'TOTP') {
              <generic-callout tone="info">{{ 'privacy.confirm.sentApp' | t }}</generic-callout>
            } @else {
              <generic-callout tone="info" [live]="true">
                {{
                  'privacy.confirm.sentMail'
                    | t: { mail: delivery()?.maskedEmail ?? '', minutes: minutesLeft() }
                }}
              </generic-callout>
            }
            <generic-otp-input
              [label]="'privacy.confirm.code' | t"
              [length]="6"
              [disabled]="busy() || expired()"
              [(value)]="code"
            />
            <p class="hint">{{ 'privacy.confirm.codeHint' | t }}</p>
            @if (scopeToType()) {
              <generic-input
                [label]="'privacy.confirm.typeScope' | t: { scope: scopeToType() }"
                [required]="true"
                [disabled]="busy()"
                [hint]="'privacy.confirm.typeScopeHint' | t"
                [value]="typed()"
                (valueChange)="typed.set($event)"
              />
            }
          </div>
        }
      }

      @if (sendError()) {
        <generic-callout tone="danger" [live]="true">{{ sendError() | t }}</generic-callout>
      }
      @if (error() && !needsApp()) {
        <generic-callout tone="danger" [live]="true">{{ error() }}</generic-callout>
      }

      <div footer class="actions">
        <generic-button variant="ghost" [disabled]="busy() || sending()" (click)="cancelled.emit()">
          {{ 'common.actions.cancel' | t }}
        </generic-button>
        @if (step() === 'password') {
          <generic-button
            variant="primary"
            [disabled]="password().length === 0 || sending()"
            (click)="sendCode()"
          >
            {{ (sending() ? 'privacy.confirm.sending' : 'privacy.confirm.sendCode') | t }}
          </generic-button>
        } @else {
          <generic-button variant="ghost" [disabled]="busy() || sending()" (click)="back()">
            {{ 'privacy.confirm.back' | t }}
          </generic-button>
          @if (delivery()?.method !== 'TOTP' && !needsApp()) {
            <generic-button
              variant="secondary"
              [disabled]="busy() || sending()"
              (click)="sendCode()"
            >
              {{ (sending() ? 'privacy.confirm.sending' : 'privacy.confirm.resend') | t }}
            </generic-button>
          }
          <generic-button
            [variant]="destructive() ? 'danger' : 'primary'"
            [disabled]="!ready() || busy() || sending()"
            (click)="submit()"
          >
            {{ (busy() ? 'privacy.confirm.confirming' : confirmLabelKey()) | t }}
          </generic-button>
        }
      </div>
    </generic-modal>
  `,
  styleUrl: './strong-confirmation-dialog.component.css',
})
export class StrongConfirmationDialogComponent {
  private readonly verification = inject(PrivacyVerificationService);

  readonly open = input(false);
  readonly title = input.required<string>();
  /** What is going to happen, said before the person confirms. */
  readonly message = input('');
  /** Translation key of the confirm button. */
  readonly confirmLabelKey = input('privacy.confirm.confirm');
  /** Text the person must type for an irreversible action; empty for a plain confirmation. */
  readonly scopeToType = input('');
  readonly destructive = input(false);
  /** The action is of a resolver: it needs the authenticator app, an e-mailed code is refused. */
  readonly requiresTotp = input(false);
  /** The back end said the resolver has no authenticator app: the error comes with the way to turn it on. */
  readonly totpMissing = input(false);
  readonly busy = input(false);
  /** Message of the last failure of the action, already in the person language. */
  readonly error = input('');

  readonly confirmed = output<StrongConfirmation>();
  readonly cancelled = output<void>();

  protected readonly step = signal<Step>('password');
  protected readonly password = signal('');
  protected readonly code = signal('');
  protected readonly typed = signal('');
  protected readonly delivery = signal<CodeDelivery | null>(null);
  protected readonly sending = signal(false);
  /** Translation key of why the code could not be asked for. */
  protected readonly sendError = signal('');
  private readonly expiresAt = signal<number | null>(null);
  private readonly now = signal(Date.now());

  /** The code was mailed but this action will only take one from the authenticator app. */
  protected readonly needsApp = computed(
    () =>
      this.totpMissing() ||
      (this.requiresTotp() && this.delivery() !== null && this.delivery()?.method !== 'TOTP'),
  );
  protected readonly expired = computed(() => {
    const at = this.expiresAt();
    return at !== null && this.now() >= at;
  });
  protected readonly minutesLeft = computed(() => {
    const at = this.expiresAt();
    return at === null ? CODE_LIFETIME_MINUTES : Math.max(1, Math.ceil((at - this.now()) / 60_000));
  });
  protected readonly ready = computed(
    () =>
      this.step() === 'code' &&
      !this.needsApp() &&
      !this.expired() &&
      this.password().length > 0 &&
      this.code().length === 6 &&
      (!this.scopeToType() || this.typed().trim() === this.scopeToType()),
  );

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), 5_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));

    // Never keep a password or a code once the dialog is closed; it opens again at step 1.
    effect(() => {
      if (!this.open()) {
        untracked(() => this.reset());
      }
    });
  }

  private reset(): void {
    this.step.set('password');
    this.password.set('');
    this.code.set('');
    this.typed.set('');
    this.delivery.set(null);
    this.sending.set(false);
    this.sendError.set('');
    this.expiresAt.set(null);
  }

  /** Asks for the code with the password; the same call sends it again. */
  protected sendCode(): void {
    if (this.password().length === 0 || this.sending()) return;
    this.sending.set(true);
    this.sendError.set('');
    this.verification.request(this.password()).subscribe({
      next: delivery => {
        this.sending.set(false);
        this.delivery.set(delivery);
        this.code.set('');
        this.now.set(Date.now());
        this.expiresAt.set(Date.now() + CODE_LIFETIME_MINUTES * 60_000);
        this.step.set('code');
      },
      error: (error: unknown) => {
        this.sending.set(false);
        const reason = error instanceof CodeRequestError ? error.reason : 'generic';
        this.sendError.set(`privacy.confirm.errors.${reason}`);
      },
    });
  }

  /** Goes back to the password, e.g. to correct it. */
  protected back(): void {
    this.step.set('password');
    this.code.set('');
    this.sendError.set('');
  }

  protected submit(): void {
    if (!this.ready() || this.busy()) return;
    this.confirmed.emit({
      password: this.password(),
      twoFactorCode: this.code(),
      typedScope: this.scopeToType() ? this.typed().trim() : undefined,
    });
    // A code is single use: the next attempt needs a fresh one.
    this.code.set('');
  }
}
