import { ChangeDetectionStrategy, Component, input, model, output } from '@angular/core';

import { GenericButton, GenericModal } from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../../core/a11y/overlay-focus.directive';
import { TPipe } from '../../../../../core/i18n';
import { SentCheckComponent } from '../sent-check/sent-check.component';

/** Where the delivery stands: on its way, or done. */
export type DeliveryPhase = 'sending' | 'sent';

/**
 * The delivery in motion: a paper plane flies while the attempt is on its way, and it ends in a
 * green tick with "¡Entrega exitosa!". Under `prefers-reduced-motion` nothing moves: the plane
 * stays still and the tick shows at once. It cannot be dismissed: the page moves on by itself.
 */
@Component({
  selector: 'app-submit-sent-dialog',
  imports: [GenericButton, GenericModal, OverlayFocusDirective, SentCheckComponent, TPipe],
  template: `
    <generic-modal size="sm" [open]="open()" [dismissable]="false" [title]="title() | t">
      <div class="stage" role="status">
        @if (phase() === 'sending') {
          <svg class="plane" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
            <path d="M4 22 L44 4 L32 44 L23 28 Z M23 28 L44 4" />
          </svg>
          <p>{{ 'theoretical.attempt.sent.sending' | t }}</p>
        } @else {
          <app-sent-check size="4.5rem" />
          <p>{{ 'theoretical.attempt.sent.text' | t }}</p>
        }
      </div>
      <div footer class="actions">
        @if (phase() === 'sent') {
          <generic-button variant="primary" (click)="skip.emit()">
            {{ 'theoretical.attempt.sent.seeResult' | t }}
          </generic-button>
        }
      </div>
    </generic-modal>
  `,
  styles: [
    `
      .stage {
        display: grid;
        justify-items: center;
        gap: 0.75rem;
        min-height: 9rem;
        align-content: center;
        text-align: center;
      }

      .stage p {
        margin: 0;
        font-weight: 600;
      }

      .plane {
        width: 4rem;
        height: 4rem;
        fill: none;
        stroke: var(--tpi-primary);
        stroke-width: 3;
        stroke-linejoin: round;
        stroke-linecap: round;
      }

      @media (prefers-reduced-motion: no-preference) {
        .plane {
          animation: fly 0.9s ease-in-out infinite alternate;
        }
      }

      @keyframes fly {
        from {
          transform: translate(-0.75rem, 0.5rem) rotate(-6deg);
        }

        to {
          transform: translate(0.75rem, -0.5rem) rotate(6deg);
        }
      }

      .actions {
        display: flex;
        justify-content: flex-end;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SubmitSentDialogComponent {
  /** Whether the dialog is open (two-way, so the page can close it). */
  readonly open = model(false);

  /** On its way, or done. */
  readonly phase = input<DeliveryPhase>('sending');

  /** The student asked to see the result without waiting. */
  readonly skip = output<void>();

  /**
   * The key of the dialog title, which names it for assistive technology.
   * @returns the title key of the current phase
   */
  title(): string {
    return this.phase() === 'sending'
      ? 'theoretical.attempt.sent.sendingTitle'
      : 'theoretical.attempt.sent.title';
  }
}
