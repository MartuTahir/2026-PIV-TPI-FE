import {
  ChangeDetectionStrategy,
  Component,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';

import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { PROFILE_HELP_TOPICS } from '../../help-topics';
import {
  GenericBadge,
  GenericButton,
  GenericCard,
  GenericConfirmModal,
  GenericDrawer,
  GenericInput,
  GenericIcon,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { SecondaryEmailResult } from '../../data-access/secondary-email.api';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';

/**
 * What the parent reports to the card: the server's answer to the address, or `confirmed` once the
 * code was accepted. The card closes its drawer on `verification_resent` and `confirmed`.
 */
export type SecondaryEmailOutcome = SecondaryEmailResult | 'confirmed';

/** Presentational backup-email card. It does not call the backend. */
@Component({
  selector: 'app-secondary-email-card',
  standalone: true,
  imports: [
    HelpHintComponent,
    GenericIcon,
    OverlayFocusDirective,
    GenericBadge,
    GenericButton,
    GenericCard,
    GenericConfirmModal,
    GenericDrawer,
    GenericInput,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './secondary-email-card.component.html',
  styleUrl: '../../../../shared/ui/security-row.css',
})
export class SecondaryEmailCardComponent {
  protected readonly help = PROFILE_HELP_TOPICS;

  readonly email = input<string | null>(null);
  readonly verified = input(false);
  readonly busy = input(false);
  readonly outcome = input<SecondaryEmailOutcome | null>(null);
  /** Whether a Google account is linked. Its address is the backup address while it is. */
  readonly googleLinked = input(false);
  readonly googleEmail = input<string | null>(null);
  /** The backend asked for the unlink to be accepted first. */
  readonly unlinkRequired = input(false);
  readonly emailSubmit = output<string>();
  /** The address, once the person accepted that saving it unlinks Google. */
  readonly unlinkAccepted = output<string>();
  readonly codeSubmit = output<string>();
  readonly resend = output<void>();
  readonly remove = output<void>();
  readonly opened = output<void>();

  protected readonly formOpen = signal(false);
  protected readonly confirmOpen = signal(false);
  protected readonly draft = signal('');
  protected readonly code = signal('');
  protected readonly unlinkNoticeOpen = signal(false);
  /** "Confirm" was pressed with no address: the field says so instead of the button doing nothing. */
  protected readonly emailMissing = signal(false);
  /** "Confirm" was pressed with a code that is not 6 characters long. */
  protected readonly codeInvalid = signal(false);
  private pendingEmail = '';

  constructor() {
    effect(() => {
      const outcome = this.outcome();
      if (outcome === 'verification_resent' || outcome === 'confirmed') {
        this.formOpen.set(false);
      }
    });
    effect(() => {
      if (this.unlinkRequired()) this.openUnlinkNotice(untracked(() => this.draft().trim()));
    });
  }

  protected openForm(): void {
    this.draft.set('');
    this.code.set('');
    this.emailMissing.set(false);
    this.codeInvalid.set(false);
    this.formOpen.set(true);
    this.opened.emit();
  }

  protected submitEmail(): void {
    if (this.busy()) return;
    const email = this.draft().trim();
    if (!email) {
      this.emailMissing.set(true);
      return;
    }
    // The notice comes after the address is known, and before anything is sent.
    if (this.googleLinked() && email.toLowerCase() !== this.googleEmail()?.toLowerCase()) {
      this.openUnlinkNotice(email);
      return;
    }
    this.emailSubmit.emit(email);
  }

  protected acceptUnlink(): void {
    this.unlinkNoticeOpen.set(false);
    this.formOpen.set(true);
    this.unlinkAccepted.emit(this.pendingEmail);
  }

  protected cancelUnlink(): void {
    this.unlinkNoticeOpen.set(false);
    this.pendingEmail = '';
    this.formOpen.set(true);
  }

  private openUnlinkNotice(email: string): void {
    this.pendingEmail = email;
    this.formOpen.set(false);
    this.unlinkNoticeOpen.set(true);
  }

  protected submitCode(): void {
    if (this.busy()) return;
    if (this.code().trim().length !== 6) {
      this.codeInvalid.set(true);
      return;
    }
    this.codeSubmit.emit(this.code().trim());
  }

  protected askRemove(): void {
    if (this.busy()) return;
    this.confirmOpen.set(true);
  }

  protected confirmRemove(): void {
    this.confirmOpen.set(false);
    this.remove.emit();
  }
}
