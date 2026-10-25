import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';

import { GenericButton, GenericDrawer, GenericInput, GenericSpinner } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { TPipe } from '../../../../core/i18n';

/**
 * Drawer where the user pastes the URL Discord redirected to after authorizing
 * the faculty bot (guild_id) or personal identify (code).
 */
@Component({
  selector: 'app-discord-return-drawer',
  standalone: true,
  imports: [
    GenericButton,
    GenericDrawer,
    GenericInput,
    GenericSpinner,
    OverlayFocusDirective,
    TPipe,
  ],
  template: `
    <generic-drawer
      [open]="open()"
      (closed)="onClosed()"
      [title]="titleKey() | t"
      [subtitle]="helpKey() | t"
      [closeLabel]="'common.actions.cancel' | t"
      size="md"
      side="right"
    >
      <form class="return-form" (submit)="$event.preventDefault(); submit()">
        @if (expiresAt(); as expires) {
          <p class="return-expires">
            {{ 'notifications.discordReturn.expiresAt' | t: { date: expires } }}
          </p>
        }
        <generic-input
          [label]="'notifications.discordReturn.pasteLabel' | t"
          [placeholder]="'notifications.discordReturn.pastePlaceholder' | t"
          [hint]="'notifications.discordReturn.pasteHint' | t"
          [value]="pasted()"
          (valueChange)="pasted.set($event)"
          [disabled]="busy()"
        />
        @if (errorKey(); as error) {
          <p class="return-error" role="alert">{{ error | t }}</p>
        }
        <div class="return-actions">
          <generic-button
            type="button"
            variant="ghost"
            size="sm"
            [disabled]="busy()"
            (click)="reopen.emit()"
          >
            {{ 'notifications.discordReturn.reopen' | t }}
          </generic-button>
          <generic-button
            type="submit"
            variant="primary"
            size="sm"
            [disabled]="busy() || pasted().trim().length === 0"
          >
            @if (busy()) {
              <generic-spinner size="sm" />
            }
            {{ 'notifications.discordReturn.confirm' | t }}
          </generic-button>
        </div>
      </form>
    </generic-drawer>
  `,
  styles: `
    .return-form {
      display: grid;
      gap: var(--space-4);
    }

    .return-expires,
    .return-error {
      margin: 0;
    }

    .return-expires {
      color: var(--tpi-text-secondary);
    }

    .return-error {
      color: var(--tpi-danger, var(--danger));
    }

    .return-actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: var(--space-2);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DiscordReturnDrawerComponent {
  readonly open = input(false);
  readonly busy = input(false);
  readonly expiresAt = input<string | null>(null);
  readonly errorKey = input<string | null>(null);
  readonly titleKey = input('notifications.discordReturn.botTitle');
  readonly helpKey = input('notifications.discordReturn.botHelp');

  readonly confirmed = output<string>();
  readonly reopen = output<void>();
  readonly closed = output<void>();

  readonly pasted = signal('');

  submit(): void {
    const value = this.pasted().trim();
    if (this.busy() || value.length === 0) {
      return;
    }
    this.confirmed.emit(value);
  }

  onClosed(): void {
    this.pasted.set('');
    this.closed.emit();
  }
}
