import { ChangeDetectionStrategy, Component, inject, input, model, output } from '@angular/core';

import {
  GenericButton,
  GenericCallout,
  GenericCheckbox,
  GenericModal,
  GenericSkeleton,
} from '@2026-p4-fe/ui';

import { OverlayFocusDirective } from '../../../../core/a11y/overlay-focus.directive';
import { I18nPort, TPipe } from '../../../../core/i18n';
import { ActivationPreview } from '../../data-access/calibration.models';

/** Where the activation is: asking the server which challenges move, choosing, or confirming. */
export type ActivationPhase = 'loading' | 'review' | 'confirming';

/**
 * "Activar la calibración": the challenges that move to the passed calibration, all checked at
 * first, and the ones that stay with the previous one because they already have graded attempts.
 * The page asks the preview and confirms with its token; this dialog only shows and chooses.
 */
@Component({
  selector: 'app-activation-modal',
  imports: [
    GenericButton,
    GenericCallout,
    GenericCheckbox,
    GenericModal,
    GenericSkeleton,
    OverlayFocusDirective,
    TPipe,
  ],
  templateUrl: './activation-modal.component.html',
  styleUrl: './activation-modal.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ActivationModalComponent {
  private readonly i18n = inject(I18nPort);

  readonly open = model(false);
  readonly phase = input<ActivationPhase>('loading');
  /** The server's answer; null while it loads or after it failed. */
  readonly preview = input<ActivationPreview | null>(null);
  readonly selected = input<ReadonlySet<string>>(new Set());
  /** Why the last step failed, already in words; empty when nothing failed. */
  readonly message = input('');

  readonly challengeToggle = output<{ id: string; checked: boolean }>();
  readonly confirm = output<void>();
  readonly retry = output<void>();

  /**
   * @param position place of the challenge in its list, from 1
   * @returns a readable reference to it; never a piece of its id
   */
  protected challengeLabel(position: number): string {
    // TODO(G-CHALLENGE): the preview only returns ids; show the title once the backend sends it.
    return this.i18n.t('courses.calibration.activation.challenge', { position });
  }
}
