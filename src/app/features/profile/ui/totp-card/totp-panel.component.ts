import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';

import { I18nPort } from '../../../../core/i18n';
import { ApiError } from '../../../../core/models/problem-details.model';
import { ToastService } from '../../../../core/services/toast.service';
import { TotpApi, TotpSetup, TotpStatus } from '../../data-access/totp.api';
import { TotpCardComponent } from './totp-card.component';

const ERROR_KEYS: Record<string, string> = {
  'invalid-code': 'profile.totp.errors.invalidCode',
  'invalid-password': 'profile.totp.errors.invalidPassword',
  'too-many-attempts': 'profile.totp.errors.tooManyAttempts',
  'totp-already-active': 'profile.totp.errors.alreadyActive',
  'totp-not-active': 'profile.totp.errors.notActive',
  'totp-setup-required': 'profile.totp.errors.setupRequired',
  'totp-setup-conflict': 'profile.totp.errors.setupConflict',
};

/**
 * Owns the authenticator-app requests. The card stays free of HTTP, and the
 * key and the recovery codes live here only while the side panel is open.
 */
@Component({
  selector: 'app-totp-panel',
  standalone: true,
  imports: [TotpCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-totp-card
      [status]="status()"
      [busy]="busy()"
      [setup]="setup()"
      [recoveryCodes]="recoveryCodes()"
      [error]="error()"
      [loadFailed]="loadFailed()"
      (retry)="retry()"
      (setupSubmit)="startSetup($event)"
      (confirmSubmit)="confirm($event)"
      (regenerateSubmit)="regenerate($event)"
      (disableSubmit)="disable($event.password, $event.code)"
      (dismissed)="forget()"
    />
  `,
})
export class TotpPanelComponent {
  private readonly api = inject(TotpApi);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nPort);

  protected readonly status = signal<TotpStatus | null>(null);
  protected readonly busy = signal(false);
  protected readonly setup = signal<TotpSetup | null>(null);
  protected readonly recoveryCodes = signal<string[] | null>(null);
  protected readonly error = signal<string | null>(null);
  /** The first read of the status failed: nothing to show yet, so the card offers to retry. */
  protected readonly loadFailed = signal(false);

  constructor() {
    this.reload();
  }

  protected startSetup(password: string): void {
    this.begin();
    this.api.setup(password).subscribe({
      next: setup => {
        this.busy.set(false);
        this.setup.set(setup);
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  protected confirm(code: string): void {
    this.begin();
    this.api.confirm(code).subscribe({
      next: ({ recoveryCodes }) => this.showCodes(recoveryCodes),
      error: (error: unknown) => this.fail(error),
    });
  }

  protected regenerate(code: string): void {
    this.begin();
    this.api.regenerateRecoveryCodes(code).subscribe({
      next: ({ recoveryCodes }) => this.showCodes(recoveryCodes),
      error: (error: unknown) => this.fail(error),
    });
  }

  protected disable(password: string, code: string): void {
    this.begin();
    this.api.disable(password, code).subscribe({
      next: () => {
        this.busy.set(false);
        // The answer is enough to know it is off: the card does not wait for the read below.
        this.status.set({ enabled: false, pending: false, recoveryCodesRemaining: 0 });
        this.toast.success(this.i18n.t('profile.totp.disabled'));
        this.reload();
      },
      error: (error: unknown) => this.fail(error),
    });
  }

  /** The side panel closed: the key and the codes are not kept anywhere. */
  protected forget(): void {
    this.setup.set(null);
    this.recoveryCodes.set(null);
    this.error.set(null);
  }

  /** Shows the new codes. The status is set from the answer, and the read only refreshes it. */
  private showCodes(codes: string[]): void {
    this.busy.set(false);
    this.setup.set(null);
    this.recoveryCodes.set(codes);
    this.status.set({ enabled: true, pending: false, recoveryCodesRemaining: codes.length });
    this.reload();
  }

  protected retry(): void {
    this.loadFailed.set(false);
    this.reload();
  }

  private begin(): void {
    this.error.set(null);
    this.busy.set(true);
  }

  private reload(): void {
    this.api.status().subscribe({
      next: status => {
        this.loadFailed.set(false);
        this.status.set(status);
      },
      // With nothing to show the card says so and offers to retry. With something already
      // there (set from an answer) it keeps it: no toast on every visit for a read that failed.
      error: () => {
        if (!this.status()) this.loadFailed.set(true);
      },
    });
  }

  private fail(error: unknown): void {
    this.busy.set(false);
    const slug = error instanceof ApiError ? error.slug : null;
    const key = (slug ? ERROR_KEYS[slug] : undefined) ?? 'profile.totp.errors.unknown';
    this.error.set(this.i18n.t(key));
  }
}
