import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';

import { GenericButton } from '@2026-p4-fe/ui';

import { TPipe } from '../../../../core/i18n';

/** A cohort's invitation code with a button that copies it to the clipboard. */
@Component({
  selector: 'app-invitation-code-chip',
  standalone: true,
  imports: [GenericButton, TPipe],
  templateUrl: './invitation-code-chip.component.html',
  styleUrl: './invitation-code-chip.component.css',
  host: { '[class]': 'layout()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InvitationCodeChipComponent {
  readonly code = input.required<string>();
  /** `inline` sits in a text row; `box` is the framed block at the foot of a square card. */
  readonly layout = input<'inline' | 'box'>('inline');

  /** True for two seconds after a successful copy. */
  readonly copied = signal(false);

  async copy(): Promise<void> {
    const code = this.code();
    if (!code) return;

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(code);
        this.copied.set(true);
        setTimeout(() => this.copied.set(false), 2000);
      }
    } catch {
      // The clipboard can be blocked (permissions, insecure context): keep the code visible.
      this.copied.set(false);
    }
  }
}
