import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
} from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCallout,
  GenericCard,
  GenericCheckbox,
  GenericCodeBlock,
  GenericDrawer,
  GenericInput,
  GenericModal,
  GenericOtpInput,
  GenericText,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { TPipe } from '../../../../core/i18n';
import { TotpSetup, TotpStatus } from '../../data-access/totp.api';

/** What the side panel is doing: turning the app on, or replacing the recovery codes. */
type Flow = 'enable' | 'regenerate';

/** The six digits of the app. */
const CODE_LENGTH = 6;
/** With this many recovery codes left or fewer, the card asks for new ones. */
const FEW_CODES = 3;

/** Presentational authenticator-app card. It does not call the backend. */
@Component({
  selector: 'app-totp-card',
  standalone: true,
  imports: [
    OverlayFocusDirective,
    GenericBadge,
    GenericButton,
    GenericCallout,
    GenericCard,
    GenericCheckbox,
    GenericCodeBlock,
    GenericDrawer,
    GenericInput,
    GenericModal,
    GenericOtpInput,
    GenericText,
    GenericTitle,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './totp-card.component.html',
  styleUrl: './totp-card.component.css',
})
export class TotpCardComponent {
  /** Null until the first read answers. */
  readonly status = input<TotpStatus | null>(null);
  readonly busy = input(false);
  /** The key of a setup that is waiting for its first code. */
  readonly setup = input<TotpSetup | null>(null);
  /** Shown once, right after turning TOTP on or replacing the codes. Never stored. */
  readonly recoveryCodes = input<string[] | null>(null);
  /** Already translated; shown inside whatever panel is open. */
  readonly error = input<string | null>(null);

  readonly setupSubmit = output<string>();
  readonly confirmSubmit = output<string>();
  readonly regenerateSubmit = output<string>();
  readonly disableSubmit = output<{ password: string; code: string }>();
  /** The side panel or the modal closed: the panel forgets the key and the codes. */
  readonly dismissed = output<void>();

  protected readonly flow = signal<Flow | null>(null);
  protected readonly drawerOpen = computed(() => this.flow() !== null);
  protected readonly disableOpen = signal(false);
  protected readonly password = signal('');
  protected readonly code = signal('');
  /** The person went past the key and is typing the first code. */
  protected readonly keyRead = signal(false);
  /** The person says the recovery codes are somewhere safe. */
  protected readonly saved = signal(false);

  /** Where the side panel stands, from what the panel handed down. */
  protected readonly stage = computed<'password' | 'key' | 'code' | 'codes'>(() => {
    if (this.recoveryCodes()) return 'codes';
    if (this.flow() === 'regenerate') return 'code';
    if (!this.setup()) return 'password';
    return this.keyRead() ? 'code' : 'key';
  });

  protected readonly codesText = computed(() => (this.recoveryCodes() ?? []).join('\n'));
  protected readonly lowOnCodes = computed(() => {
    const status = this.status();
    return !!status?.enabled && status.recoveryCodesRemaining <= FEW_CODES;
  });

  constructor() {
    // Turning it off worked: the confirmation has nothing left to ask.
    effect(() => {
      const status = this.status();
      if (status && !status.enabled) this.disableOpen.set(false);
    });
  }

  protected openEnable(): void {
    this.reset();
    this.flow.set('enable');
  }

  protected openRegenerate(): void {
    this.reset();
    this.flow.set('regenerate');
  }

  protected openDisable(): void {
    this.reset();
    this.disableOpen.set(true);
  }

  protected onDrawerOpen(open: boolean): void {
    if (open) return;
    this.finish();
  }

  protected onDisableOpen(open: boolean): void {
    this.disableOpen.set(open);
    if (!open) this.dismissed.emit();
  }

  protected submitPassword(): void {
    if (!this.password() || this.busy()) return;
    this.setupSubmit.emit(this.password());
    this.password.set('');
  }

  protected submitCode(code: string = this.code()): void {
    if (code.length !== CODE_LENGTH || this.busy()) return;
    this.code.set('');
    if (this.flow() === 'regenerate') this.regenerateSubmit.emit(code);
    else this.confirmSubmit.emit(code);
  }

  protected submitDisable(): void {
    if (!this.password() || this.code().length !== CODE_LENGTH || this.busy()) return;
    this.disableSubmit.emit({ password: this.password(), code: this.code() });
    this.password.set('');
    this.code.set('');
  }

  /** Closes the side panel. The panel forgets the key and the codes. */
  protected finish(): void {
    this.flow.set(null);
    this.dismissed.emit();
  }

  private reset(): void {
    this.password.set('');
    this.code.set('');
    this.saved.set(false);
    this.keyRead.set(false);
  }
}
