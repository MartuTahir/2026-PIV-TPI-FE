import { inject, signal } from '@angular/core';

import type { Observable } from 'rxjs';

import { I18nPort } from '../../../core/i18n';
import { ApiError } from '../../../core/models/problem-details.model';
import { ToastService } from '../../../core/services/toast.service';
import type { StrongConfirmation } from './privacy.models';

/** One action waiting for the double confirmation. */
export interface ConfirmRequest {
  readonly title: string;
  readonly message?: string;
  /** Text to type for an irreversible action. */
  readonly scopeToType?: string;
  readonly destructive?: boolean;
  /** Resolver actions (decide, execute) need the authenticator app: an e-mailed code is not enough. */
  readonly requiresTotp?: boolean;
  /** Translation key of the confirm button. */
  readonly confirmLabelKey?: string;
  /** Sends the action; the flow stays open and shows the error if it fails. */
  readonly run: (confirmation: StrongConfirmation) => Observable<unknown>;
  /** Called once the action succeeded, after the dialog closed. */
  readonly done?: () => void;
  /** A text of this screen for a failure it knows (e.g. an expired download); `null` uses the common one. */
  readonly errorText?: (error: unknown) => string | null;
  /** Called when the person closes the dialog without confirming. */
  readonly cancelled?: () => void;
  /** Translation key of the success toast. */
  readonly successKey?: string;
}

/**
 * Drives the strong-confirmation dialog of a screen: `ask()` opens it for an action, `confirm()`
 * sends it, a failure is told inside the dialog (never as a toast, the calls are quiet) and the
 * person can retry with a fresh code. Create it in an injection context with `createConfirmFlow()`.
 */
export class ConfirmFlow {
  readonly pending = signal<ConfirmRequest | null>(null);
  readonly busy = signal(false);
  readonly error = signal('');
  /** The back end refused because the resolver has no authenticator app (needs TOTP). */
  readonly totpMissing = signal(false);

  constructor(
    private readonly i18n: I18nPort,
    private readonly toast: ToastService,
  ) {}

  ask(request: ConfirmRequest): void {
    this.error.set('');
    this.totpMissing.set(false);
    this.pending.set(request);
  }

  cancel(): void {
    if (this.busy()) return;
    const request = this.pending();
    this.pending.set(null);
    this.error.set('');
    this.totpMissing.set(false);
    request?.cancelled?.();
  }

  confirm(confirmation: StrongConfirmation): void {
    const request = this.pending();
    if (!request || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.totpMissing.set(false);
    request.run(confirmation).subscribe({
      next: () => {
        this.busy.set(false);
        this.pending.set(null);
        if (request.successKey) this.toast.success(this.i18n.t(request.successKey));
        request.done?.();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.totpMissing.set(
          error instanceof ApiError && error.code === 'USERS_PRIVACY_TOTP_REQUIRED',
        );
        this.error.set(
          request.errorText?.(error) ??
            (error instanceof ApiError ? error.message : this.i18n.t('privacy.errors.generic')),
        );
      },
    });
  }
}

export function createConfirmFlow(): ConfirmFlow {
  return new ConfirmFlow(inject(I18nPort), inject(ToastService));
}
