import { ChangeDetectionStrategy, Component, effect, input, output, signal } from '@angular/core';

import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { PROFILE_HELP_TOPICS } from '../../help-topics';
import {
  GenericBadge,
  GenericButton,
  GenericCard,
  GenericConfirmModal,
  GenericIcon,
  GenericOtpInput,
  GenericText,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { VERIFICATION_CODE_LENGTH } from '../../../../core/utils/verification-code';
import { GoogleButtonComponent } from '../../../../core/google/google-button.component';

/** Presentational Google account card. It does not call the backend. */
@Component({
  selector: 'app-google-account-card',
  standalone: true,
  imports: [
    HelpHintComponent,
    GenericIcon,
    GenericBadge,
    GenericButton,
    GenericCard,
    GenericConfirmModal,
    GenericOtpInput,
    GenericText,
    GoogleButtonComponent,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './google-account-card.component.html',
  styleUrl: './google-account-card.component.css',
})
export class GoogleAccountCardComponent {
  protected readonly help = PROFILE_HELP_TOPICS;

  /** Whether a Google account is linked. */
  readonly linked = input(false);
  /** The address Google reported. Shown only while linked. */
  readonly email = input<string | null>(null);
  readonly busy = input(false);
  /** The code went to the institutional mailbox and the link is waiting for it. */
  readonly codeStep = input(false);
  /** Whether the notice that another backup address is replaced is open. */
  readonly replacementOpen = input(false);

  /** The ID token Google returned. */
  readonly credential = output<string>();
  /** Google cannot be reached or is not configured. */
  readonly unavailable = output<void>();
  readonly codeSubmit = output<string>();
  readonly codeCancel = output<void>();
  readonly unlinkConfirm = output<void>();
  readonly replacementAccept = output<void>();
  readonly replacementCancel = output<void>();

  protected readonly code = signal('');
  /** The institutional code has the same length as every verification code. */
  protected readonly codeLength = VERIFICATION_CODE_LENGTH;
  protected readonly unlinkOpen = signal(false);
  protected readonly replacementShown = signal(false);

  constructor() {
    effect(() => this.replacementShown.set(this.replacementOpen()));
    effect(() => {
      if (this.codeStep()) this.code.set('');
    });
  }

  protected submitCode(): void {
    const value = this.code().trim();
    if (value.length !== this.codeLength || this.busy()) return;
    this.codeSubmit.emit(value);
  }

  protected askUnlink(): void {
    if (!this.busy()) this.unlinkOpen.set(true);
  }

  protected confirmUnlink(): void {
    this.unlinkOpen.set(false);
    this.unlinkConfirm.emit();
  }
}
