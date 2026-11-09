import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericInput,
  GenericModal,
  GenericOtpInput,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { TPipe } from '../../../../core/i18n';
import type { StrongConfirmation } from '../../data-access/privacy.models';

/**
 * The one double confirmation of every ARCO action: password plus a fresh second-factor code, and,
 * for irreversible actions, typing the scope (request number, batch or person name).
 *
 * Focus stays inside while open but Escape or Cancel always leaves (no keyboard trap, WCAG 2.1.2),
 * and the kit modal announces the dialog to a screen reader. It owns no request: the caller sends
 * `confirmed` and reports a failure back through `error`, so the dialog stays open to retry. The
 * password and the code are cleared whenever it closes.
 */
@Component({
  selector: 'app-strong-confirmation-dialog',
  standalone: true,
  imports: [
    GenericButton,
    GenericCallout,
    GenericInput,
    GenericModal,
    GenericOtpInput,
    OverlayFocusDirective,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <generic-modal
      size="sm"
      [tone]="destructive() ? 'danger' : 'primary'"
      [open]="open()"
      [title]="title()"
      [subtitle]="'privacy.confirm.subtitle' | t"
      [dismissable]="!busy()"
      (closed)="cancelled.emit()"
    >
      @if (message()) {
        <p class="lead">{{ message() }}</p>
      }
      <div class="form">
        <generic-input
          type="password"
          autocomplete="current-password"
          [label]="'privacy.confirm.password' | t"
          [required]="true"
          [disabled]="busy()"
          [value]="password()"
          (valueChange)="password.set($event)"
        />
        <generic-otp-input
          [label]="'privacy.confirm.code' | t"
          [length]="6"
          [disabled]="busy()"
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

      @if (error()) {
        <generic-callout tone="danger" [live]="true">{{ error() }}</generic-callout>
      }

      <div footer class="actions">
        <generic-button variant="ghost" [disabled]="busy()" (click)="cancelled.emit()">
          {{ 'common.actions.cancel' | t }}
        </generic-button>
        <generic-button
          [variant]="destructive() ? 'danger' : 'primary'"
          [disabled]="!ready() || busy()"
          (click)="submit()"
        >
          {{ (busy() ? 'privacy.confirm.sending' : confirmLabelKey()) | t }}
        </generic-button>
      </div>
    </generic-modal>
  `,
  styles: `
    .lead {
      margin: 0 0 var(--space-4, 1rem);
      color: var(--tpi-text-secondary);
    }
    .form {
      display: grid;
      gap: var(--space-4, 1rem);
    }
    .hint {
      margin: 0;
      color: var(--tpi-text-secondary);
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: var(--space-2, 0.5rem);
    }
  `,
})
export class StrongConfirmationDialogComponent {
  readonly open = input(false);
  readonly title = input.required<string>();
  readonly message = input('');
  /** Translation key of the confirm button. */
  readonly confirmLabelKey = input('privacy.confirm.confirm');
  /** Text the person must type for an irreversible action; empty for a plain confirmation. */
  readonly scopeToType = input('');
  readonly destructive = input(false);
  readonly busy = input(false);
  /** Message of the last failure, already in the person language. */
  readonly error = input('');

  readonly confirmed = output<StrongConfirmation>();
  readonly cancelled = output<void>();

  protected readonly password = signal('');
  protected readonly code = signal('');
  protected readonly typed = signal('');

  protected readonly ready = computed(
    () =>
      this.password().length > 0 &&
      this.code().length === 6 &&
      (!this.scopeToType() || this.typed().trim() === this.scopeToType()),
  );

  constructor() {
    // Never keep a password or a code once the dialog is closed.
    effect(() => {
      if (!this.open()) {
        untracked(() => {
          this.password.set('');
          this.code.set('');
          this.typed.set('');
        });
      }
    });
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
