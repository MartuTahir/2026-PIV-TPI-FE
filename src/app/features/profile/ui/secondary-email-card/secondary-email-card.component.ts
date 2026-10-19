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

import { HelpHintComponent } from '../../../../core/ui/help-hint/help-hint.component';
import { PROFILE_HELP_TOPICS } from '../../help-topics';
import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericDrawer,
  GenericInput,
  GenericModal,
  GenericText,
  GenericIcon,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { SecondaryEmailResult } from '../../data-access/secondary-email.api';
import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';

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
    GenericCallout,
    GenericCard,
    GenericDrawer,
    GenericInput,
    GenericModal,
    GenericText,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './secondary-email-card.component.html',
  styleUrl: './secondary-email-card.component.css',
})
export class SecondaryEmailCardComponent {
  protected readonly help = PROFILE_HELP_TOPICS;

  readonly email = input<string | null>(null);
  readonly verified = input(false);
  readonly busy = input(false);
  readonly outcome = input<SecondaryEmailResult | null>(null);
  /** Whether a Google account is linked. Its address is the backup address while it is. */
  readonly googleLinked = input(false);
  readonly googleEmail = input<string | null>(null);
  /** The backend asked for the unlink to be accepted first. */
  readonly unlinkRequired = input(false);
  /** Set after the verification link is sent. A new object opens the notice again. */
  readonly sentNotice = input<{ email: string; id: number } | null>(null);

  readonly noticeClosed = output<void>();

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
  protected readonly noticeOpen = signal(false);
  private pendingEmail = '';

  /** The stored address is the one Google reported. */
  protected readonly fromGoogle = computed(
    () => this.googleLinked() && !!this.email() && this.email() === this.googleEmail(),
  );

  constructor() {
    effect(() => {
      if (this.outcome() === 'verification_resent') {
        this.formOpen.set(false);
      }
    });
    effect(() => {
      if (!this.sentNotice()) return;
      this.formOpen.set(false);
      this.noticeOpen.set(true);
    });
    effect(() => {
      if (this.unlinkRequired()) this.openUnlinkNotice(untracked(() => this.draft().trim()));
    });
  }

  protected openForm(): void {
    this.draft.set('');
    this.code.set('');
    this.formOpen.set(true);
    this.opened.emit();
  }

  protected submitEmail(): void {
    const email = this.draft().trim();
    if (!email || this.busy()) return;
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
    if (this.code().trim().length !== 6 || this.busy()) return;
    this.codeSubmit.emit(this.code().trim());
  }

  protected askRemove(): void {
    if (this.busy()) return;
    this.confirmOpen.set(true);
  }

  protected cancelRemove(): void {
    this.confirmOpen.set(false);
  }

  protected confirmRemove(): void {
    this.confirmOpen.set(false);
    this.remove.emit();
  }

  protected onNoticeOpen(open: boolean): void {
    this.noticeOpen.set(open);
    if (!open) this.noticeClosed.emit();
  }
}
