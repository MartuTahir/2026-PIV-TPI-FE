import { ChangeDetectionStrategy, Component, effect, input, output, signal } from '@angular/core';

import {
  GenericBadge,
  GenericButton,
  GenericCard,
  GenericEmptyState,
  GenericInput,
  GenericModal,
  GenericText,
  GenericTitle,
} from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';
import { SecondaryEmailResult } from '../../data-access/secondary-email.api';

/** Presentational backup-email card. It does not call the backend. */
@Component({
  selector: 'app-secondary-email-card',
  standalone: true,
  imports: [
    GenericBadge,
    GenericButton,
    GenericCard,
    GenericEmptyState,
    GenericInput,
    GenericModal,
    GenericText,
    GenericTitle,
    TPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './secondary-email-card.component.html',
  styleUrl: './secondary-email-card.component.css',
})
export class SecondaryEmailCardComponent {
  readonly email = input<string | null>(null);
  readonly verified = input(false);
  readonly busy = input(false);
  readonly outcome = input<SecondaryEmailResult | null>(null);

  readonly emailSubmit = output<string>();
  readonly codeSubmit = output<string>();
  readonly resend = output<void>();
  readonly remove = output<void>();
  readonly opened = output<void>();

  protected readonly formOpen = signal(false);
  protected readonly confirmOpen = signal(false);
  protected readonly draft = signal('');
  protected readonly code = signal('');

  constructor() {
    effect(() => {
      if (this.outcome() === 'verification_resent') {
        this.formOpen.set(false);
      }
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
    this.emailSubmit.emit(email);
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
}
